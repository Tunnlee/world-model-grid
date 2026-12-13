extends Node3D

const A = preload("res://atelier.gd")
const FLOOR = preload("res://art/parquet.gdshader")
var gold := A.material("b9844e",.64)
var ivory := A.material("ffe1a0",.18,.72)
var jade := A.material("183932",.21)
var stone := A.material("48404f",.4)
var wine := A.material("833956",.27)
var night := A.material("383157",.26)
var lavender := A.material("c59ee3",.32,.42)
var midnight := A.material("17213d",.24)
var pearl := A.material("e4b79b",.4)
var static_set := Node3D.new()
var staircase := Node3D.new()
var stage_lift := Node3D.new()
var clock_hand: Node3D
var cast_members := []
var carriage := Node3D.new()

func _ready() -> void:
	add_child(static_set)
	for side in [-1,1]:
		var parquet := ShaderMaterial.new()
		parquet.shader = FLOOR
		parquet.set_shader_parameter("stone",Color("31423a" if side<0 else "48374c"))
		parquet.set_shader_parameter("inlay",Color("ecba81" if side<0 else "d3a1c6"))
		parquet.set_shader_parameter("dream",float(side>0))
		A.piece(static_set,"box",Vector3(side*6.43,-.15,-4),Vector3(12.3,.3,25),parquet)
		for dx in [.285,.375]:
			A.piece(static_set,"box",Vector3(side*dx,.021,-4),Vector3(.028,.04,25),gold)
	_hotel()
	_plaza()
	fittings()
	_inhabitants()
	A.batch(static_set)

func arch(center: Vector3, span: float, rise: float, radius: float, ink: Material) -> void:
	var points := PackedVector3Array()
	for i in 33:
		var angle := PI*i/32.0
		points.append(center+Vector3(cos(angle)*span,sin(angle)*rise,0))
	A.tube(static_set,points,radius,ink)

func column(x: float,z: float, height: float) -> void:
	for part in [[0.13,.26,.83,gold],[.32,.17,.7,jade],[height/2,height-.62,.52,jade],[height-.24,.11,.75,gold],[height-.04,.28,.87,jade]]:
		A.piece(static_set,"column",Vector3(x,part[0],z),Vector3(part[2],part[1],part[2]),part[3])
	for i in 8:
		var phi := TAU*i/8.0
		var offset := Vector3(cos(phi)*.25,height*.51,sin(phi)*.25)
		A.piece(static_set,"column",Vector3(x,0,z)+offset,Vector3(.037,height-.9,.037),gold)

func _hotel() -> void:
	for z in [-6.,-10.,-14.]:
		for x in [-10.7,-7.45,-4.20,-.95]: column(x,z,3.45)
		for x in [-9.075,-5.825,-2.575]:
			arch(Vector3(x,3.39,z),1.64,2.05,.20,jade)
			arch(Vector3(x,3.39,z+.14),1.65,2.05,.049,gold)
			arch(Vector3(x,3.39,z+.17),1.46,1.84,.023,ivory)
		A.piece(static_set,"box",Vector3(-5.83,5.70,z),Vector3(10.23,.35,.53),jade)
		A.piece(static_set,"box",Vector3(-5.83,5.54,z+.25),Vector3(10.23,.047,.06),gold)
	A.piece(static_set,"box",Vector3(-6.7,3.1,-14.6),Vector3(13.3,6.2,.40),jade)
	for i in 17:
		var x := -12.0+i*.68
		A.piece(static_set,"box",Vector3(x,2.5,-14.36),Vector3(.49,4.2,.06),A.material("446050",.35))
	for x in [-8.2,-3.1]:
		var center := Vector3(x,3.94,-8.1)
		A.rod(static_set,center+Vector3.UP*1.65,center,.025,gold)
		for k in 12:
			var angle := TAU*k/12.0
			var end := center+Vector3(cos(angle)*.86,-.32,sin(angle)*.86)
			A.rod(static_set, center-Vector3.UP*.5,end,.025,gold)
			A.piece(static_set,"orb",end+Vector3.UP*.12,Vector3(.15,.32,.15),ivory)
	var desk := Vector3(-4.8,0,-8.9)
	A.piece(static_set,"box",desk+Vector3.UP*.52,Vector3(3.5,1.04,1),jade)
	A.piece(static_set,"box",desk+Vector3.UP*1.09,Vector3(3.7,.12,1.1),gold)
	for i in 21:
		A.piece(static_set,"box",desk+Vector3(-1.61+i*.16,.57,.514),Vector3(.033,.83,.026),gold)
	A.signboard(static_set,"THE   REVERIE",Vector3(-4.68,2.9,-10.1),.37,Color("ffe0a0"))
	for x in [-8.7,-7.0]:
		A.piece(static_set,"column",Vector3(x,.37,-3.85),Vector3(.74,.45,.74),wine)
		A.piece(static_set,"orb",Vector3(x,.76,-4.02),Vector3(.72,.78,.36),wine)
		A.piece(static_set,"column",Vector3(x,.15,-3.85),Vector3(.51,.16,.51),gold)
	for i in 12:
		var a := TAU*i/12.
		var mark := A.piece(static_set,"box",Vector3(-2.54+.54*sin(a),3.77+.54*cos(a),-5.8),Vector3(.034,.12,.045),ivory)
		mark.rotation.z = -a
	clock_hand = Node3D.new()
	add_child(clock_hand)
	clock_hand.position = Vector3(-2.54,3.77,-5.77)
	A.piece(clock_hand,"box",Vector3(0,.23,0),Vector3(.032,.46,.043),gold)
	A.piece(clock_hand,"orb",Vector3.ZERO,Vector3.ONE*.105,ivory)

func _plaza() -> void:
	for i in 11:
		var x := 1.9+i*1.33
		var h := 3.25+absf(sin(i*4.31))*6.7
		var z := -14.8-sin(i*3.7)*2.0
		for tier in 3:
			var w := 1.47-tier*.35
			A.piece(static_set,"box",Vector3(x,h*(.42+tier*.12),z),Vector3(w,h*(.84-tier*.15),w*1.12),night if i%2 else midnight)
		for row in int(h*1.45):
			for col in 3:
				if (i*7+row*5+col)%5 != 0:
					A.piece(static_set,"box",Vector3(x+(col-1)*.33,.3+row*.55,z+.837),Vector3(.12,.24,.025),ivory if (row+i)%3 else lavender)
	for j in 3:
		var x := 2.9+j*3.16
		var z := -7.65-float(j%2)*1.8
		A.piece(static_set,"box",Vector3(x,1.66,z-.61),Vector3(2.92,3.32,1.39),wine if j%2 else night)
		for post in [-1.15,1.15]:
			A.piece(static_set,"column",Vector3(x+post,1.15,z+.18),Vector3(.27,2.3,.27),pearl)
		for tier in 4:
			A.piece(static_set,"column",Vector3(x,2.36+tier*.11,z+.05),Vector3(3.16-tier*.08,.1,1.65-tier*.08),gold if tier%2 else wine)
		for k in 17:
			var a := PI*k/16.
			A.piece(static_set,"orb",Vector3(x+1.47*cos(a),2.39,z+.06+.73*sin(a)),Vector3.ONE*.085,ivory)
		A.signboard(static_set,["M I D N I G H T","G O L D E N   H O U R","T H E   L Y R I C"][j], Vector3(x,2.95,z+.106),.215,Color("ffdfa7"))
		arch(Vector3(x,3.35,z-.06),1.39,1.14,.078,gold)
		for ray in 9:
			var a := PI*(ray+1)/10.
			A.rod(static_set,Vector3(x,3.4,z-.06),Vector3(x+1.27*cos(a),3.42+1.02*sin(a),z-.06),.016,pearl)
	add_child(staircase)
	staircase.position = Vector3(7.1,0,-5.1)
	var rail := PackedVector3Array()
	for i in 37:
		var a := -1.45+i*.112
		var at := Vector3(2.25*cos(a),.21+i*.126,1.53*sin(a))
		var tread := A.piece(staircase,"box",at,Vector3(1.18,.13,.36),pearl if i%2 else wine)
		tread.rotation.y = -a
		var outer := at+Vector3(cos(a)*.56,.04,sin(a)*.56)
		if i%2 == 0:
			A.rod(staircase,outer,outer+Vector3.UP*.6,.021,gold)
		rail.append(outer+Vector3.UP*.60)
	A.tube(staircase,rail,.043,ivory)
	A.batch(staircase)
	add_child(stage_lift)
	A.piece(stage_lift,"orb",Vector3.ZERO,Vector3(.78,1.14,.77),night)
	for side in [-1,1]:
		A.piece(stage_lift,"column",Vector3(0,side*.39,0),Vector3(.72,.06,.72),gold)
	A.piece(stage_lift,"orb",Vector3(0,.07,.32),Vector3(.42,.57,.12),ivory)
	A.batch(stage_lift)

func _inhabitants() -> void:
	for i in 7:
		var guest := Node3D.new()
		add_child(guest)
		var cloth := A.material(["673e47","273f3b","645284","4e6578","795160","334a6b","a96d41"][i])
		A.piece(guest,"cone",Vector3(0,.60,0),Vector3(.37,.67,.35),cloth)
		A.piece(guest,"orb",Vector3(0,1.,0),Vector3(.224,.26,.224),pearl)
		A.piece(guest,"column",Vector3(0,1.13,0),Vector3(.32,.046,.31),cloth)
		A.piece(guest,"column",Vector3(0,1.18,0),Vector3(.21,.1,.19),cloth)
		for side in [-1,1]:
			A.rod(guest,Vector3(side*.079,.31,0),Vector3(side*.094,.04,.012),.043,midnight)
		A.batch(guest)
		cast_members.append(guest)
	add_child(carriage)
	A.piece(carriage,"box",Vector3(0,.23,0),Vector3(.89,.12,.50),gold)
	for i in 3:
		A.piece(carriage,"box",Vector3(.07*i,.39+.155*i,0),Vector3(.65-.085*i,.16,.38),wine if i%2 else jade)
	for x in [-.32,.32]:
		for z in [-.20,.20]:
			A.piece(carriage,"orb",Vector3(x,.115,z),Vector3.ONE*.19,midnight)
	A.batch(carriage)

func animate(time: float) -> void:
	clock_hand.rotation.z = -time*.13
	staircase.rotation.y = .18*sin(time*.21)*pow(maxf(0,sin(time*.075)),3)
	stage_lift.position = Vector3(6.9+.72*sin(time*.22),2.7+1.7*sin(time*.22-.55),-8.15+.6*cos(time*.22))
	stage_lift.rotation.z = .16*sin(time*.44)
	for i in cast_members.size():
		var guest: Node3D = cast_members[i]
		var angle := time*(.14+i*.019)+i*1.83
		var distance := clampf(sin(angle)*1.36,-1,1)
		var x := (2.65+i*.68 if i>2 else -6.0+i*.63)+distance*(1.21+i*.06)
		var z := -6.5-.8*(i%3)+.46*cos(angle)
		guest.position = Vector3(x,absf(sin(time*6.6+i))*.027*float(absf(distance)<.99),z)
		guest.rotation.y = 1.48*cos(angle)
	carriage.position = cast_members[0].position+Vector3(.55,0,.11)

func poster(image: Texture2D, center: Vector3, w: float, h: float) -> void:
	A.piece(static_set,"box",center,Vector3(w+.105,h+.105,.12),gold)
	var art := StandardMaterial3D.new()
	art.albedo_texture = image
	art.roughness = .83
	art.emission_enabled = true
	art.emission_texture = image
	art.emission = Color.WHITE
	art.emission_energy_multiplier = .16
	var quad := QuadMesh.new()
	quad.size = Vector2(w,h)
	var panel := MeshInstance3D.new()
	panel.mesh = quad
	panel.material_override = art
	static_set.add_child(panel)
	panel.position = center + Vector3.BACK*.064

func fittings() -> void:
	for x in [-9.075,-5.825,-2.575]:
		poster(preload("res://art/passage.webp"),Vector3(x,2.65,-10.65),2.67,4.8)
		for side in [-1,1]:
			var at := Vector3(x+side*1.29,2.38,-9.14)
			A.rod(static_set,at+Vector3.FORWARD*.65,at,.042,gold)
			A.piece(static_set,"column",at,Vector3(.18,.48,.18),ivory)
	# Floating crown links the two houses. Its last stones break the curve at the river.
	for i in 34:
		var x := -9.+i*.55
		if absf(x)<.55: continue
		var y := 4.85+.52*cos(x*.32)
		var z := -10.6+.26*sin(x*.53)
		var block := A.piece(static_set,"box",Vector3(x,y,z),Vector3(.58,.18,.74),pearl if x>0 else gold)
		block.rotation.z = -.17*sin(x*.32) + (sin(x*5.)*.17 if absf(x)<1.5 else 0.)
	for j in 3:
		var x := 2.9+j*3.16
		var z := -7.65-float(j%2)*1.8
		poster([preload("res://art/midnight.webp"),preload("res://art/lyric.webp"),preload("res://art/midnight.webp")][j],Vector3(x,1.29,z+.13),1.12,1.93)
		for side in [-1,1]:
			var at := Vector3(x+side*.93,1.16,z+.145)
			A.piece(static_set,"box",at,Vector3(.43,1.75,.09),midnight)
			for k in 4:
				A.piece(static_set,"box",at+Vector3(0,k*.23-.43,.06),Vector3(.40,.028,.028),gold)
			A.piece(static_set,"orb",at+Vector3(0,.65,.075),Vector3(.16,.3,.10),ivory)
	for x in [-7.0,-1.32]:
		for level in 3:
			var y := 4.1+level*.27
			A.piece(static_set,"box",Vector3(x,y,-13),Vector3(3.3-level*.22,.18,2.1-level*.21),gold if level==1 else jade)
