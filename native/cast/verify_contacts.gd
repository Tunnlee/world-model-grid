extends SceneTree

const Cast = preload("res://cast.gd")
const Board = preload("res://installation.gd")

var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("run")

func _require(value: bool, message: String) -> void:
	if not value and not failures.has(message):
		failures.append(message)

func _test(world: Dictionary, dream: bool) -> void:
	var stage := Node3D.new()
	root.add_child(stage)
	stage.position = Vector3(3.05 if dream else -3.05,0,0)
	var board := Board.new()
	stage.add_child(board)
	board.setup(dream)
	board.set_snapshot(world,42)
	var visitor := Cast.new()
	stage.add_child(visitor)
	visitor.setup(dream,board)
	var lift_seen := false
	var returned := false
	var cancelled := false
	var contact_seen := false
	var deviation := 0.0
	var shake := 0.0
	var board_baseline := board.transform
	var initial_grid: Array = world.grid.duplicate(true)
	var base_distance := 0.0
	var occupied: Vector2i
	for n in 3200:
		var time := n/60.0
		visitor.perform(time,1.0/60,true,false,world)
		if is_instance_valid(visitor.carried):
			occupied = visitor.cell
			_require(int(world.grid[occupied.y][occupied.x])==1,"Grasped an empty cell")
			_require(visitor.marker.visible and not visitor.original.visible,"Occupancy cue lost")
			_require(visitor.carried.get_parent()==visitor.grip,"Miniature not attached to glove")
			base_distance = visitor.carried.global_position.distance_to(visitor.original.global_position)
			lift_seen = lift_seen or base_distance>.16
			# Interrupt a second complete handoff while the object is in the air.
			if returned and not cancelled and base_distance>.16:
				visitor.perform(time,1.0/60,false,true,world)
				_require(not visitor.visible and not visitor.marker.visible, "Inspection left extra geometry")
				_require(board.entity_at(occupied.y,occupied.x).visible,"Inspection hid the actual Piggie")
				cancelled = true
		elif lift_seen and not returned:
			returned = true
			_require(base_distance<.07,"Miniature jumped during release")
			_require(board.entity_at(occupied.y,occupied.x).visible,"Placement did not restore source")
		if visitor.planted:
			var visit := fmod(time+.42,30)
			if visit>5.10 and visit<15.60:
				contact_seen = true
				for i in 2:
					var wrist: Node3D = visitor.joints["Wrist"+visitor.SIDE[i]]
					var palm := wrist.to_global(Vector3(0,-.122,.035))
					var rail := board.to_global(visitor.rim_anchor(i))
					deviation = maxf(deviation,palm.distance_to(rail))
			if n==460:
				world.step=1
			shake=maxf(shake,absf(board.rotation.x))
	_require(initial_grid==world.grid,"Decoration changed the scientific grid")
	if dream:
		_require(contact_seen and deviation<.035,"Hands lost moving rim")
		_require(shake>.0001,"Rim contact produced no response")
		visitor.cancel()
		_require(board.transform.is_equal_approx(board_baseline),"Cancel did not restore the table")
		print("SoulGlad maximum palm-to-rail error %.6f; peak table rotation %.6f rad" % [deviation,shake])
	else:
		_require(lift_seen and returned and cancelled,"Missing full lift, return, or interruption")
		print("Concierge completed pickup, placement and interruption")
	stage.free()

func run() -> void:
	var grid: Array = []
	for row in 8:
		var cells: Array = []
		cells.resize(8)
		cells.fill(0)
		grid.append(cells)
	grid[2][0]=1
	grid[0][7]=1
	grid[4][4]=2
	var world := {"grid":grid, "status":"running", "step":0}
	_test(world,false)
	_test(world,true)
	for issue in failures:
		push_error(issue)
	quit(0 if failures.is_empty() else 1)
