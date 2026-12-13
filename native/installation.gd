extends Node3D

const A = preload("res://atelier.gd")
const PITCH := 0.4375
var dream := false
var figures := {}
var codes := {}
var seed_value := -1
var enamel := true
static var miniatures := {}
var coordinates := Node3D.new()

func cell_position(row: int, col: int) -> Vector3:
	return Vector3((col-3.5)*PITCH, 1.22, (row-3.5)*PITCH)

func entity_at(row: int, col: int) -> Node3D:
	return figures.get(Vector2i(col,row))

func setup(is_dream: bool) -> void:
	dream = is_dream
	var brass := A.material("c39256" if not dream else "c39ba6", 0.63)
	var dark := A.material("193936" if not dream else "302344", 0.34)
	for x in [-1.45,1.45]:
		for z in [-1.45,1.45]:
			A.piece(self,"column",Vector3(x,.51,z),Vector3(.28,1.02,.28),brass)
			A.piece(self,"box",Vector3(x,.07,z),Vector3(.48,.14,.48),dark)
	for layer in [[.83,.18,3.82,dark],[.95,.07,3.91,brass],[1.06,.15,3.82,dark],[1.15,.045,3.76,brass]]:
		A.piece(self,"box",Vector3(0,layer[0],0),Vector3(layer[2],layer[1],layer[2]),layer[3])
	var palette := ["284841","32534a","24433e"] if not dream else ["374d71","44597e","354765"]
	for row in 8:
		for col in 8:
			var pos := cell_position(row,col)
			A.piece(self,"box",pos-Vector3.UP*.033,Vector3(PITCH-.012,.066,PITCH-.012),A.material(palette[(row*3+col+row*col)%3],.25))
	for side in [-1,1]:
		A.piece(self,"box",Vector3(side*1.795,1.195,0),Vector3(.065,.05,3.62),brass)
		A.piece(self,"box",Vector3(0,1.195,side*1.795),Vector3(3.62,.05,.065),brass)
	A.signboard(self, "G O L D E N   H O U R" if dream else "T H E   R E V E R I E",Vector3(0,1.065,1.918),.102,Color("fff0bb"))
	A.batch(self)
	add_child(coordinates)
	coordinates.hide()
	for i in 8:
		var along := (i-3.5)*PITCH
		for at in [Vector3(along,1.231,-1.81),Vector3(-1.81,1.231,along)]:
			var letter := A.signboard(coordinates,str(i),at,.134,Color("171725"))
			letter.outline_size = 4
			letter.outline_modulate = Color("ffe8ba")
			letter.rotation.x = -PI*.5

func set_snapshot(world: Dictionary, seed_id: int) -> void:
	for row in 8:
		for col in 8:
			var key := Vector2i(col,row)
			var value := int(world.grid[row][col])
			if value == codes.get(key,0) and seed_value == seed_id:
				continue
			if figures.has(key):
				figures[key].free()
				figures.erase(key)
			codes[key] = value
			if value != 0:
				var model := _miniature(value, posmod(hash(Vector3i(row,col,seed_id)),3))
				model.name = "Cell_%d_%d" % [row,col]
				add_child(model)
				model.position = cell_position(row,col)
				figures[key] = model
	seed_value = seed_id

func _miniature(code: int, variant: int) -> Node3D:
	var piece := Node3D.new()
	var cache_key := Vector3i(code,variant if code == 1 else 0,int(enamel))
	if miniatures.has(cache_key):
		var figurine := MeshInstance3D.new()
		figurine.mesh = miniatures[cache_key]
		piece.add_child(figurine)
		return piece
	var bird := code == 2
	var body := A.material("c74745" if bird else "89b85d", .23 if enamel else 0.0)
	var light := A.material("ffe9b5" if bird else "bee292")
	var ink := A.material("242135")
	var gold := A.material("d8ab65",.5)
	A.piece(piece,"orb",Vector3(0,.14,0),Vector3(.29,.285,.27),body)
	for side in [-1,1]:
		A.piece(piece,"orb",Vector3(side*.067,.177,.108),Vector3(.078,.084,.045),A.material("fff5d7"))
		A.piece(piece,"orb",Vector3(side*.068,.18,.131),Vector3(.031,.043,.023),ink)
		if bird:
			A.piece(piece,"orb",Vector3(side*.123,.12,-.016),Vector3(.065,.115,.15),A.material("922f47"))
		else:
			A.piece(piece,"orb",Vector3(side*.082,.26,-.017),Vector3(.079,.083,.055),body)
	var nose := A.piece(piece,"cone" if bird else "orb",Vector3(0,.125,.131),Vector3(.112,.079,.077),gold if bird else light)
	if bird:
		nose.rotation.x = PI*.5
		A.piece(piece,"orb",Vector3(-.018,.284,-.016),Vector3(.054,.094,.046),body).rotation.z = .43
	else:
		for side in [-1,1]:
			A.piece(piece,"orb",Vector3(side*.024,.128,.167),Vector3(.017,.023,.009),ink)
		if variant == 1:
			A.piece(piece,"cone",Vector3(0,.288,0),Vector3(.109,.103,.109),gold)
		elif variant == 2:
			A.piece(piece,"orb",Vector3(0,.25,-.015),Vector3(.213,.091,.177),A.material("627785",.45))
	# These cast-enamel miniatures are rigid. One coloured surface is enough
	# for every part, and all placements of the same mould share its geometry.
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for part: MeshInstance3D in piece.get_children():
		var source := part.mesh.surface_get_arrays(0)
		var vertices: PackedVector3Array = source[Mesh.ARRAY_VERTEX]
		var normals: PackedVector3Array = source[Mesh.ARRAY_NORMAL]
		var normal_xform := part.basis.inverse().transposed()
		for index in source[Mesh.ARRAY_INDEX]:
			tool.set_color(part.material_override.albedo_color)
			tool.set_normal((normal_xform*normals[index]).normalized())
			tool.add_vertex(part.transform*vertices[index])
		part.free()
	var glaze := StandardMaterial3D.new()
	glaze.vertex_color_use_as_albedo = true
	glaze.vertex_color_is_srgb = true
	glaze.metallic = .22 if enamel else 0.0
	glaze.roughness = .38 if enamel else .84
	tool.set_material(glaze)
	tool.index()
	var figurine := MeshInstance3D.new()
	figurine.mesh = tool.commit()
	miniatures[cache_key] = figurine.mesh
	piece.add_child(figurine)
	return piece
