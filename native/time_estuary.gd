extends Node3D

const A = preload("res://atelier.gd")
const SILK = preload("res://art/time_silk.gdshader")
var silks := []
var mechanism := Node3D.new()
var brass := A.material("cf9958",.69)
var porcelain := A.material("ffd698",.28,.65)
var amethyst := A.material("9984cc",.42,.32)
var light: OmniLight3D
var motes := MultiMesh.new()
var vessel := Node3D.new()

func course(t: float) -> Vector3:
	# The far reach drops through the astrolabe and bends underneath both salons.
	var rise := maxf(t-.36,0.)
	return Vector3(.53*sin(t*12.8)+.35*sin(t*25.2)*rise, -.23+29.0*rise*rise, 7.1-25.0*t+4.3*rise)

func _ready() -> void:
	for layer in 4:
		var mesh := SurfaceTool.new()
		mesh.begin(Mesh.PRIMITIVE_TRIANGLES)
		var slices := 95
		for i in slices:
			for corner in [Vector2(0,0), Vector2(1,0), Vector2(1,1), Vector2(0,0), Vector2(1,1), Vector2(0,1)]:
				var t: float = (i+corner.y)/slices
				var center := course(t)
				var angle := sin(t*14.+layer*.66)*.82+layer*.48
				var span := (.41+smoothstep(.30,.64,t)*1.03)*(1.+.25*sin(t*20.+layer*.64))
				var q: float = (corner.x*2.-1)*span
				mesh.set_uv(Vector2(corner.x,t))
				mesh.add_vertex(center+Vector3(q*cos(angle)+sin(t*20.+layer)*.14,.043*layer+q*sin(angle)*.42,q*sin(angle)))
		var strand := MeshInstance3D.new()
		var ink := ShaderMaterial.new()
		ink.shader = SILK
		ink.set_shader_parameter("layer",layer*1.)
		ink.render_priority = layer
		strand.mesh = mesh.commit()
		strand.material_override = ink
		strand.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(strand)
		silks.append(ink)
	add_child(mechanism)
	mechanism.position = Vector3(.05,3.25,-7.65)
	mechanism.rotation = Vector3(-.22,.3,-.15)
	for ring in 5:
		var radius := 2.19+ring*.185
		var start := -.93+ring*.44
		var end := start+3.85+ring*.22
		var arc := PackedVector3Array()
		for j in 64:
			var phi := lerpf(start,end,j/63.)
			arc.append(Vector3(cos(phi)*radius,sin(phi)*radius,ring*.074+.27*sin(phi*2.+ring*.3)))
		A.tube(mechanism,arc,.058 if ring%2==0 else .023,brass if ring<3 else amethyst)
	for i in 56:
		var a := TAU*i/60.
		if i in range(8,14) or i in range(34,40): continue
		var p := Vector3(cos(a),sin(a),0)
		A.rod(mechanism,p*2.22,p*(2.43 if i%5==0 else 2.32),.028 if i%5==0 else .016,porcelain)
	for i in 8:
		var a := PI*.53+TAU*i/12.
		var dial := A.signboard(mechanism,["XII","XI","X","IX","VIII","VII","VI","V"][i],Vector3(cos(a)*1.95,sin(a)*1.95,.21),.31,Color("ffe1a6"))
		dial.rotation.z = a-PI*.5
	A.batch(mechanism)
	motes.transform_format = MultiMesh.TRANSFORM_3D
	motes.use_colors = true
	var mote := SphereMesh.new()
	mote.radial_segments = 6
	mote.rings = 2
	var pigment := StandardMaterial3D.new()
	pigment.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	pigment.vertex_color_use_as_albedo = true
	mote.material = pigment
	motes.mesh = mote
	motes.instance_count = 130
	var sparks := MultiMeshInstance3D.new()
	sparks.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	sparks.multimesh = motes
	add_child(sparks)
	for i in motes.instance_count:
		motes.set_instance_color(i,Color("ffe3b3") if i%2==0 else Color("beabf8"))
	add_child(vessel)
	for i in 5:
		var x := (i-2)*.31
		var h := .31+.53*absf(sin(i*1.9+.4))
		A.piece(vessel,"box",Vector3(x,h*.5,0),Vector3(.21,h,.18),amethyst)
		A.piece(vessel,"cone",Vector3(x,h+.15,0),Vector3(.23,.30,.22),porcelain)
	A.batch(vessel)
	light = OmniLight3D.new()
	light.light_color = Color("f3bbaa")
	light.omni_range = 7.4
	add_child(light)
	light.position = Vector3(0,1.85,-1.6)

func animate(time: float) -> void:
	for ink: ShaderMaterial in silks:
		ink.set_shader_parameter("clock",time)
	mechanism.rotation.z = -.15+.16*sin(time*.077)
	vessel.position = course(.69+.16*sin(time*.108))+Vector3(.08,.12,0)
	vessel.rotation.y = sin(time*.17)*.73
	var crest := pow(maxf(0,cos(time*.13)),8)
	vessel.scale = Vector3.ONE*(.25+.75*crest)
	light.light_energy = .54+.25*sin(time*.4)+crest*.35
	for i in motes.visible_instance_count if motes.visible_instance_count>=0 else motes.instance_count:
		var p := fposmod(i*.618034+time*(.057+.002*(i%5)),1.)
		var t := fposmod(i*.317+.145*p,1.)
		var center := course(t)
		var distance := (1-p)*(1-p) if i%2==0 else p*p
		var x := (-1 if i%2==0 else 1)*(.14+distance*(.72+.74*t))
		var pos := center+Vector3(x,sin(p*TAU+i)*(.11+.35*distance),cos(i+p*5.3)*.32)
		var size := (.017+.008*(i%4))*minf(1.,minf(p,1.-p)*9.)
		motes.set_instance_transform(i,Transform3D(Basis().scaled(Vector3(size,size*(1.8-distance),size)),pos))
