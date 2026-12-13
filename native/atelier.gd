extends RefCounted

static var meshes := {}
static var materials := {}

static func material(pigment: String, metal := 0.0, glow := 0.0) -> StandardMaterial3D:
	var key := "%s/%s/%s" % [pigment, metal, glow]
	if not materials.has(key):
		var ink := StandardMaterial3D.new()
		ink.albedo_color = Color(pigment)
		ink.metallic = metal
		ink.roughness = 0.48 if metal > 0 else 0.72
		if glow > 0:
			ink.emission_enabled = true
			ink.emission = Color(pigment)
			ink.emission_energy_multiplier = glow
		materials[key] = ink
	return materials[key]

static func piece(parent: Node3D, kind: String, at: Vector3, size: Vector3, ink: Material) -> MeshInstance3D:
	if not meshes.has(kind):
		var mesh: PrimitiveMesh
		match kind:
			"orb":
				var sphere := SphereMesh.new()
				sphere.radial_segments = 20
				sphere.rings = 10
				mesh = sphere
			"column", "cone":
				var cylinder := CylinderMesh.new()
				cylinder.height = 1
				cylinder.top_radius = 0 if kind == "cone" else 0.5
				cylinder.radial_segments = 20
				cylinder.rings = 1
				mesh = cylinder
			_:
				mesh = BoxMesh.new()
		meshes[kind] = mesh
	var item := MeshInstance3D.new()
	item.mesh = meshes[kind]
	item.material_override = ink
	parent.add_child(item)
	item.position = at
	item.scale = size
	return item

static func rod(parent: Node3D, a: Vector3, b: Vector3, radius: float, ink: Material) -> MeshInstance3D:
	var item := piece(parent, "column", (a+b)*0.5, Vector3.ONE, ink)
	var axis := b-a
	item.basis = Basis(Quaternion(Vector3.UP, axis.normalized())).scaled_local(Vector3(radius*2, axis.length(), radius*2))
	return item

static func signboard(parent: Node3D, words: String, at: Vector3, letter: float, pigment: Color) -> Label3D:
	var sign_node := Label3D.new()
	sign_node.text = words
	sign_node.font_size = 64
	sign_node.pixel_size = letter/64.0
	sign_node.outline_size = 0
	sign_node.modulate = pigment
	parent.add_child(sign_node)
	sign_node.position = at
	return sign_node

# Batch fixed pieces in local coordinates; moving objects have their own subtree.
static func batch(parent: Node3D) -> void:
	var groups := {}
	for child in parent.get_children():
		if child is MeshInstance3D and child.mesh and child.material_override:
			var key := Vector2i(child.mesh.get_instance_id(), child.material_override.get_instance_id())
			if not groups.has(key):
				groups[key] = []
			groups[key].append(child)
	for group: Array in groups.values():
		if group.size() < 2:
			continue
		var multi := MultiMesh.new()
		multi.transform_format = MultiMesh.TRANSFORM_3D
		multi.mesh = group[0].mesh
		multi.instance_count = group.size()
		var item := MultiMeshInstance3D.new()
		item.material_override = group[0].material_override
		for i in group.size():
			multi.set_instance_transform(i, group[i].transform)
			group[i].free()
		item.multimesh = multi
		parent.add_child(item)

static func tube(parent: Node3D, points: PackedVector3Array, radius: float, ink: Material, sides := 7) -> MeshInstance3D:
	var vertices := PackedVector3Array()
	var normals := PackedVector3Array()
	var indices := PackedInt32Array()
	var axis := Vector3.UP
	for i in points.size():
		var tangent := (points[mini(i+1,points.size()-1)]-points[maxi(0,i-1)]).normalized()
		if i == 0 and absf(tangent.dot(axis)) > .93:
			axis = Vector3.RIGHT
		axis = (axis - tangent*axis.dot(tangent)).normalized()
		var other := tangent.cross(axis)
		for j in sides:
			var normal := axis*cos(TAU*j/sides) + other*sin(TAU*j/sides)
			vertices.append(points[i]+radius*normal)
			normals.append(normal)
			if i > 0:
				var a := (i-1)*sides+j
				var b := (i-1)*sides+(j+1)%sides
				indices.append_array([a,b+sides,b,a,a+sides,b+sides])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.material_override = ink
	parent.add_child(instance)
	return instance
