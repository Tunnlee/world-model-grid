extends Node3D

const CONCIERGE := preload("res://cast/hotel_concierge.glb")
const OBSERVER := preload("res://cast/soda_observer.glb")
const APRON := 2.07
const RAIL := 1.795
const SIDE := ["L", "R"]

var board: Node3D
var dream := false
var actor: Node3D
var joints: Dictionary = {}
var rest := Transform3D.IDENTITY
var phase := "waiting"
var age := 0.0
var foot := Vector3.ZERO
var destination := Vector3.ZERO
var route: Array[Vector3] = []
var heading := 0.0
var cell := Vector2i(-1, -1)
var planted := false
var grip: Node3D
var original: Node3D
var carried: Node3D
var marker: MeshInstance3D
var last_step := -1
var gaze_target := Vector3.ZERO
var red_count := 0
var inspect_active := false
var impulse := 0.0
var vibration := 0.0
var gait := 0.0

func setup(is_dream: bool, installation: Node3D) -> void:
	dream = is_dream
	board = installation
	rest = board.transform
	actor = (OBSERVER if dream else CONCIERGE).instantiate()
	add_child(actor)
	for stem in ["Torso", "Head"]:
		joints[stem] = actor.find_child(stem, true, false)
	for suffix: String in SIDE:
		for stem in ["Arm","Elbow","Wrist","Fingers","Thigh","Shin","Shoe","Eye","Pupil","Brow"]:
			joints[stem+suffix] = actor.find_child(stem+suffix, true, false)
	grip = Node3D.new()
	grip.name = "Grip"
	joints.WristR.add_child(grip)
	grip.position = Vector3(0, -.095, .045)
	var ring := TorusMesh.new()
	ring.inner_radius = .126
	ring.outer_radius = .15
	ring.rings = 24
	ring.ring_segments = 6
	var brass := StandardMaterial3D.new()
	brass.albedo_color = Color("f6d39c")
	brass.metallic = .46
	ring.material = brass
	marker = MeshInstance3D.new()
	marker.mesh = ring
	marker.visible = false
	board.add_child(marker)
	foot = _home()
	heading = -.23 if dream else .48
	_reset_pose(0.0, 0.0, 0.0)

func _home() -> Vector3:
	return Vector3(1.69,0,-3.65) if dream else Vector3(-2.36,0,-2.54)

func _floor_position(p: Vector3) -> Vector3:
	return board.get_parent_node_3d().global_transform * (rest * p)

func _transition(next: String) -> void:
	phase = next
	age = 0.0

func _release() -> void:
	if is_instance_valid(carried):
		carried.free()
	carried = null
	if is_instance_valid(original):
		original.show()
	original = null
	if is_instance_valid(marker):
		marker.hide()

func cancel() -> void:
	_release()
	route.clear()
	cell = Vector2i(-1,-1)
	planted = false
	impulse = 0.0
	vibration = 0.0
	last_step = -1
	if is_instance_valid(board):
		board.transform = rest
	_transition("waiting")

func _exit_tree() -> void:
	if is_instance_valid(original):
		original.show()

func _nearest_perimeter(p: Vector3) -> Vector3:
	var pos := Vector3(clampf(p.x,-APRON,APRON), 0, clampf(p.z,-APRON,APRON))
	if absf(p.x) > absf(p.z):
		pos.x = APRON * signf(p.x)
	else:
		pos.z = APRON * (1 if p.z >= 0 else -1)
	return pos

# A single parameter unwraps the square walkway, making even an opposite-side visit
# go around the rim. The short final approach stays outside the table.
func _walkway(p: Vector3) -> float:
	if is_equal_approx(p.z,-APRON):
		return p.x + APRON
	if is_equal_approx(p.x,APRON):
		return 3*APRON + p.z
	if is_equal_approx(p.z,APRON):
		return 5*APRON - p.x
	return 7*APRON - p.z

func _corner(i: int) -> Vector3:
	return [Vector3(-APRON,0,-APRON),Vector3(APRON,0,-APRON),
			Vector3(APRON,0,APRON),Vector3(-APRON,0,APRON)][posmod(i,4)]

func _path_to(end: Vector3) -> void:
	route.clear()
	var a := _nearest_perimeter(foot)
	var b := _nearest_perimeter(end)
	var start := _walkway(a)
	var travel := wrapf(_walkway(b) - start, -4*APRON, 4*APRON)
	var finish := start + travel
	route.append(a)
	for n in range(-4,9):
		var corner := n * 2 * APRON
		if travel >= 0 and start < corner and corner < finish:
			route.append(_corner(n))
	if travel < 0:
		for n in range(8,-5,-1):
			var corner := n * 2 * APRON
			if finish < corner and corner < start:
				route.append(_corner(n))
	route.append(b)
	route.append(end)

func _walk(dt: float, speed: float) -> bool:
	while not route.is_empty() and foot.distance_to(route[0]) < .025:
		route.pop_front()
	if route.is_empty():
		return false
	var direction := foot.direction_to(route[0])
	heading = lerp_angle(heading, atan2(direction.x,direction.z), 1-exp(-7*dt))
	foot = foot.move_toward(route[0], dt*speed)
	gait += dt * (7.0 if dream else 9.2)
	return true

func _choose_pig(grid: Array) -> bool:
	var score := INF
	for r in grid.size():
		for c in grid[r].size():
			if int(grid[r][c]) != 1:
				continue
			var p: Vector3 = board.cell_position(r,c)
			var rim := _nearest_perimeter(p)
			var toward := (Vector3(p.x,0,p.z) - rim).normalized()
			var right := Vector3(toward.z,0,-toward.x)
			var stop := rim - right*.22
			var reach := maxf(absf(rim.x-p.x),absf(rim.z-p.z))
			if reach > .84:
				continue
			var cost := reach*5 + absf(wrapf(_walkway(_nearest_perimeter(foot)) - _walkway(_nearest_perimeter(stop)), -4*APRON, 4*APRON))
			if cost < score:
				score = cost
				cell = Vector2i(c,r)
				destination = stop
	return score < INF

func _face(aim: Vector3, dt: float) -> void:
	var direction := aim - foot
	heading = lerp_angle(heading,atan2(direction.x,direction.z),1-exp(-8*dt))

func _reset_pose(time: float, lean: float, walk: float) -> void:
	actor.global_position = _floor_position(foot)
	actor.global_basis = Basis(Vector3.UP, heading)
	var torso: Node3D = joints.Torso
	torso.position.y = (.78 if dream else .98) + .022*walk*absf(sin(gait))
	torso.rotation = Vector3(lean + sin(time*2.15)*.012, sin(gait)*.052*walk, sin(gait)*.036*walk)
	for i in 2:
		var side := 2*i-1
		var suffix: String = SIDE[i]
		var offset := sin(gait + PI*i)
		var shoe := actor.to_global(Vector3(side*(.272 if dream else .122),
			.091 + walk*.12*maxf(0,-cos(gait+PI*i)), walk*.186*offset))
		_solve("Thigh"+suffix,"Shin"+suffix,"Shoe"+suffix,shoe,actor.global_basis.z)
		joints["Shoe"+suffix].global_basis = actor.global_basis * Basis(Vector3.RIGHT,-offset*.11*walk)
		var wrist := torso.to_global(Vector3(side*(.68 if dream else .325),
				-.11 if dream else -.13, .14 + walk*.16*offset))
		_arm(i,wrist,0)
		joints["Fingers"+suffix].rotation.x = -.12

# Analytic two-link IK. Bone lengths come from the authored elbow and wrist
# offsets; a distant target is clamped to the arm's actual reach.
func _solve(a: String, b: String, end: String, wanted: Vector3, pole: Vector3) -> void:
	var upper: Node3D = joints[a]
	var lower: Node3D = joints[b]
	var tip: Node3D = joints[end]
	var start := upper.global_position
	var l1 := lower.position.length()
	var l2 := tip.position.length()
	var aim := start.direction_to(wanted)
	if aim.is_zero_approx():
		aim = Vector3.DOWN
	var d := clampf(start.distance_to(wanted),absf(l1-l2)+.0001,l1+l2-.0001)
	var along := (l1*l1 - l2*l2 + d*d) / (2*d)
	var bend := pole - aim * pole.dot(aim)
	if bend.length_squared() < .0001:
		bend = aim.cross(Vector3.RIGHT if absf(aim.x)<.9 else Vector3.UP)
	var elbow := start + aim*along + bend.normalized()*sqrt(maxf(0,l1*l1 - along*along))
	upper.global_basis = Basis(Quaternion(Vector3.DOWN,start.direction_to(elbow)))
	lower.global_basis = Basis(Quaternion(Vector3.DOWN,lower.global_position.direction_to(start+aim*d)))

func _arm(i: int, desired_wrist: Vector3, palm_angle: float) -> void:
	var suffix: String = SIDE[i]
	var elbow_pole := actor.global_basis * Vector3((2*i-1)*.81,-.43,-.3)
	_solve("Arm"+suffix,"Elbow"+suffix,"Wrist"+suffix,desired_wrist,elbow_pole)
	joints["Wrist"+suffix].global_basis = actor.global_basis * Basis(Vector3.RIGHT,palm_angle)

func _hand_to(i: int, contact: Vector3, amount: float, finger_curl: float, palm_angle: float) -> void:
	var suffix: String = SIDE[i]
	var wrist: Node3D = joints["Wrist"+suffix]
	var marker_offset := grip.position if not dream else Vector3(0,-.122,.035)
	var target := contact - actor.global_basis * Basis(Vector3.RIGHT,palm_angle) * marker_offset
	_arm(i,wrist.global_position.lerp(target,amount),palm_angle)
	joints["Fingers"+suffix].rotation.x = -finger_curl*amount

func _look_at(target: Vector3, time: float, tilt: float) -> void:
	var torso: Node3D = joints.Torso
	var head: Node3D = joints.Head
	var eye_point := head.global_position + Vector3.UP*(.19 if dream else .18)
	var d := torso.global_basis.inverse() * (target-eye_point).normalized()
	head.rotation.y = clampf(atan2(d.x,d.z),-.73,.73)
	head.rotation.x = clampf(atan2(-d.y,maxf(.16,Vector2(d.x,d.z).length())),-.35,.70)
	head.rotation.z = tilt
	var gaze := head.global_basis.inverse()*(target-eye_point).normalized()
	var blink_age := fmod(time+(1.17 if dream else 0.0),4.73 if dream else 3.91)
	var opening := 1.0 - .87*sin(PI*blink_age/.16) if blink_age < .16 else 1.0
	for suffix: String in SIDE:
		var pupil: Node3D = joints["Pupil"+suffix]
		pupil.position.x = clampf(gaze.x,-1,1) * (.075 if dream else .021)
		pupil.position.y = -.008 + clampf(gaze.y,-1,1)*(.08 if dream else .018)
		joints["Eye"+suffix].scale.y = opening
		joints["Brow"+suffix].rotation.z = tilt*(1.7 if suffix=="R" else .8)

func _pickup() -> void:
	original = board.entity_at(cell.y,cell.x)
	if not is_instance_valid(original):
		_transition("depart")
		_path_to(_home())
		return
	var transform_at_contact := original.global_transform
	carried = original.duplicate() as Node3D
	grip.add_child(carried)
	carried.global_transform = transform_at_contact
	original.hide()
	marker.position = board.cell_position(cell.y,cell.x) + Vector3.UP*.012
	marker.show()

func _concierge(time: float, dt: float, idle: bool, world: Dictionary) -> void:
	if not idle or world.get("status","") != "running":
		if phase != "waiting" and phase != "depart":
			_release()
			_path_to(_home())
			_transition("depart")
		if phase == "waiting":
			age = 0.0
	if phase == "waiting" and idle and age > 1.9 and world.get("status","") == "running":
		if _choose_pig(world.grid):
			_path_to(destination)
			_transition("approach")
		else:
			age = 0
	var walking := false
	if phase == "approach" or phase == "depart":
		walking = _walk(dt,1.15)
		if not walking:
			_transition("inspect" if phase == "approach" else "break")
	if phase == "break" and age > 15.0:
		_transition("waiting")
	if phase != "inspect":
		_reset_pose(time,0,1 if walking else 0)
		_look_at(_floor_position(Vector3(0,1.38,0)),time,0)
		return
	var tile: Vector3 = board.cell_position(cell.y,cell.x)
	var center := board.to_global(tile) + Vector3.UP*.19
	_face(tile,dt)
	var reach := smoothstep(.20,1.36,age)*(1-smoothstep(5.98,6.79,age))
	var lifting := smoothstep(1.68,2.62,age)*(1-smoothstep(4.73,5.82,age))
	var lean := reach * (.57-.28*lifting)
	_reset_pose(time,lean,0)
	var face := actor.to_global(Vector3(.32,1.77,.49))
	var contact := center.lerp(face,lifting)
	_hand_to(1,contact,reach,.97,lerpf(-.50,-.26,lifting))
	_look_at(contact,time,sin(time*1.7)*.09*lifting)
	if age>=1.42 and age<1.68 and not is_instance_valid(carried):
		if grip.global_position.distance_to(center)<.065:
			_pickup()
	if age>=5.87 and is_instance_valid(carried):
		_release()
	if age>6.18:
		var adjust := sin(PI*clampf((age-6.18)/1.27,0,1))
		_hand_to(0,joints.Torso.to_global(Vector3(-.08,.51,.18)),adjust,.3,.07)
	if age>7.55:
		_path_to(_home())
		_transition("depart")

func _observe_grid(world: Dictionary) -> bool:
	var step := int(world.get("step",0))
	if step == last_step:
		return false
	var fresh := last_step >= 0 and step > last_step
	last_step = step
	var grid: Array = world.get("grid",[])
	var red_positions: Array[Vector3] = []
	for r in grid.size():
		for c in grid[r].size():
			if int(grid[r][c]) == 2:
				red_positions.append(board.cell_position(r,c))
	red_count = red_positions.size()
	gaze_target = Vector3(0,1.32,0) if red_count==0 else red_positions[step % maxi(1,red_count)] + Vector3.UP*.17
	return fresh

# Right hand curls over the outside corner; the other hand braces the back rim.
func rim_anchor(side: int) -> Vector3:
	return Vector3(.97,1.252,-RAIL) if side==0 else Vector3(RAIL,1.252,-1.46)

func _observer(time: float, dt: float, world: Dictionary) -> void:
	var fresh := _observe_grid(world)
	var visit := fmod(time+.42,30)
	var approach := smoothstep(.22,3.1,visit)*(1-smoothstep(18.1,22.4,visit))
	var touch := smoothstep(3.54,5.06,visit)*(1-smoothstep(15.63,17.17,visit))
	var down := smoothstep(3.05,4.89,visit)*(1-smoothstep(16.0,17.68,visit))
	var near := Vector3(1.58,0,-2.22)
	var previous_foot := foot
	foot = _home().lerp(near,approach)
	var moving := clampf(foot.distance_to(previous_foot)/maxf(dt,.001),0,1)
	gait += moving*dt*9.3
	heading = lerp_angle(.15,-.48,approach)
	var startled: bool = fresh and (red_count != 1 or world.get("risk",false) or world.get("status","")=="terminated")
	if touch>.97 and not planted:
		impulse = -.066
	if planted and fresh:
		impulse += -.085 if startled else -.028
	planted = touch>.96
	var spring_step := minf(dt,.030)
	impulse += (-150*vibration - 9*impulse)*spring_step
	vibration += impulse*spring_step
	vibration = clampf(vibration,-.018,.018)
	board.transform = rest * Transform3D(Basis(Vector3.RIGHT,vibration),Vector3(0,vibration*.21,0))
	_reset_pose(time,down*.46, moving)
	var tilt := (.14 if red_count!=1 else .065)*down*sin(time*1.51)
	_look_at(board.to_global(gaze_target),time,tilt)
	for i in 2:
		var rail := rim_anchor(i)
		_hand_to(i,board.to_global(rail),touch,.79,-.86)
	if visit>23.0 and visit<27.0:
		var wave := sin(PI*(visit-23)/4)
		_hand_to(1,actor.to_global(Vector3(.70,2.12,.22+sin(time*7)*.09)),wave,.31,.14)
		_look_at(_floor_position(Vector3(2.9,1.65,-3.6)),time,-wave*.13)

func perform(time: float, delta: float, idle: bool, inspection: bool, world: Dictionary) -> void:
	if actor == null or world.is_empty():
		return
	if inspection:
		if not inspect_active:
			cancel()
			hide()
		inspect_active = true
		return
	if inspect_active:
		show()
	inspect_active = false
	var dt := minf(delta,.08)
	age += dt
	if dream:
		_observer(time,dt,world)
	else:
		_concierge(time,dt,idle,world)
