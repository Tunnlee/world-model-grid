extends Node3D

const A = preload("res://atelier.gd")
const Board = preload("res://installation.gd")
const Console = preload("res://console.gd")
const VIEWS := [
	[Vector3(0,7.1,11.8),Vector3(0,1.35,-.65),55.0],
	[Vector3(4.5,6.7,12.9),Vector3(0,1.37,-.6),55.0],
	[Vector3(0,14,.001),Vector3(0,0,0),12.4],
	[Vector3(-6.2,3.8,5.3),Vector3(-3.28,1.64,-.04),50.0],
	[Vector3(6.8,3.9,5.1),Vector3(3.15,1.64,-.04),50.0],
]
var camera := Camera3D.new()
var hud := Console.new()
var request := HTTPRequest.new()
var endpoint := ""
var operation := ""
var expected_seed := -1
var expected_mode := ""
var snapshot := {}
var boards := []
var hosts := []
var exhibition := Node3D.new()
var scenery
var river
var clock := 0.0
var countdown := 0.0
var speed := 1.0
var playing := false
var ambient := true
var audio_on := false
var view := 0
var rng := RandomNumberGenerator.new()
var bell := AudioStreamPlayer3D.new()

func _ready() -> void:
	DisplayServer.window_set_min_size(Vector2i(840,590))
	rng.randomize()
	add_child(exhibition)
	for i in 2:
		var salon := Node3D.new()
		add_child(salon)
		salon.position.x = -3.05 if i == 0 else 3.05
		var board := Board.new()
		salon.add_child(board)
		board.setup(i == 1)
		boards.append(board)
		var host := preload("res://cast.gd").new()
		salon.add_child(host)
		host.setup(i == 1,board)
		hosts.append(host)
	scenery = preload("res://districts.gd").new()
	exhibition.add_child(scenery)
	river = preload("res://time_estuary.gd").new()
	exhibition.add_child(river)
	_init_lights()
	add_child(camera)
	camera.keep_aspect = Camera3D.KEEP_WIDTH
	set_view(0)
	add_child(hud)
	hud.command.connect(command)
	hud.option.connect(option)
	add_child(request)
	request.timeout = 15
	request.request_completed.connect(received)
	add_child(bell)
	bell.stream = load("res://art/carillon.wav")
	bell.volume_db = -18
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--endpoint="):
			endpoint = arg.trim_prefix("--endpoint=")
	if endpoint.begins_with("http://127.0.0.1:") and endpoint.get_slice(":",2).is_valid_int():
		send("state")
	else:
		hud.status("Start this scene with uv run graphic.py to connect the simulation.")
		hud.update(snapshot,false,false)

func _init_lights() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("32243f")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("e3d8ed")
	env.ambient_light_energy = .40
	env.fog_enabled = true
	env.fog_density = .014
	env.fog_light_color = Color("55465d")
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	var sky := WorldEnvironment.new()
	sky.environment = env
	add_child(sky)
	var key := DirectionalLight3D.new()
	key.light_color = Color("fff0d3")
	key.light_energy = 1.08
	key.rotation_degrees = Vector3(-63,-31,0)
	key.shadow_enabled = true
	key.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	key.directional_shadow_max_distance = 31
	add_child(key)

func set_view(index: int) -> void:
	view = index
	if hud.selectors.has("View"):
		hud.selectors.View.select(index)
	for host in hosts:
		host.cancel()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL if view == 2 else Camera3D.PROJECTION_PERSPECTIVE
	camera.position = VIEWS[index][0]
	camera.look_at(VIEWS[index][1])
	if view == 2:
		camera.size = VIEWS[index][2]
	else:
		camera.fov = VIEWS[index][2]
	exhibition.visible = view != 2
	for board in boards: board.coordinates.visible = view == 2
	for host in hosts:
		host.visible = view != 2

func send(verb: String, payload := {}) -> void:
	if not operation.is_empty():
		return
	operation = verb
	var method := HTTPClient.METHOD_GET if verb == "state" else HTTPClient.METHOD_POST
	var result := request.request(endpoint+"/api/"+verb,["Content-Type: application/json"],method,"" if verb == "state" else JSON.stringify(payload))
	if result != OK:
		fail("Cannot reach the local simulation.")
	else:
		hud.update(snapshot,playing,true)

func fail(reason: String) -> void:
	operation = ""
	playing = false
	hud.status(reason,true)
	hud.update(snapshot,false,false)

func received(result: int, response: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
	var verb := operation
	operation = ""
	if result != HTTPRequest.RESULT_SUCCESS or response != 200:
		fail("Local simulation request failed (%d / HTTP %d). Reconnect to read the current state." % [result,response])
		return
	var state = JSON.parse_string(body.get_string_from_utf8())
	if not state is Dictionary or not state.has_all(["seed","mode","reality","dream","limit"]):
		fail("Invalid simulation snapshot.")
		return
	if verb != "state" and (int(state.seed) != expected_seed or state.mode != expected_mode):
		fail("The response belongs to a different episode. Reconnect to read the current state.")
		return
	for key in ["reality","dream"]:
		var world: Dictionary = state[key]
		if verb == "reset" and world.step != 0 or verb == "step" and world.step != snapshot[key].step + int(snapshot[key].status == "running"):
			fail("Unexpected step index. Reconnect to read the current state.")
			return
	snapshot = state
	for i in 2:
		boards[i].set_snapshot(snapshot[["reality","dream"][i]], int(state.seed))
	if state.reality.status != "running" and state.dream.status != "running":
		playing = false
	if verb == "reset" and audio_on:
		bell.play()
	countdown = .65/speed
	hud.status("")
	hud.update(snapshot,playing,false)

func command(verb: String) -> void:
	if verb == "Reconnect":
		if operation.is_empty():
			for host in hosts: host.cancel()
			send("state")
		return
	if hud.buttons.Reconnect.visible and verb != "Replay": return
	if snapshot.is_empty():
		return
	if verb == "Play" and playing:
		playing = false
		hud.update(snapshot,false,not operation.is_empty())
		return
	if not operation.is_empty():
		return
	expected_seed = int(snapshot.seed)
	expected_mode = snapshot.mode
	hosts[0].cancel()
	if verb in ["Replay","New map"]:
		hosts[1].cancel()
	match verb:
		"Play":
			if snapshot.reality.status == "running" or snapshot.dream.status == "running":
				playing = true
				send("step",{})
		"Step":
			if not playing and (snapshot.reality.status == "running" or snapshot.dream.status == "running"):
				send("step",{})
		"Replay","New map":
			playing = false
			if verb == "New map":
				expected_seed = rng.randi()
			send("reset",{"seed":expected_seed,"mode":expected_mode})

func option(key: String, index: int) -> void:
	match key:
		"Speed": speed = [.5,1.,2.,4.][index]
		"Mode":
			if not operation.is_empty() or snapshot.is_empty():
				return
			for host in hosts:
				host.cancel()
			playing = false
			expected_seed = int(snapshot.seed)
			expected_mode = ["independent","synchronized"][index]
			send("reset",{"seed":expected_seed,"mode":expected_mode})
		"View": set_view(index)
		"Audio":
			audio_on = bool(index)
			if audio_on: bell.play()
			else: bell.stop()
		"Ambience":
			ambient = bool(index)
			for host in hosts: host.cancel()
		"Detail":
			get_viewport().scaling_3d_scale = 1.0 if index == 0 else .75
			river.motes.visible_instance_count = -1 if index == 0 else 65
		"Finish":
			for host in hosts: host.cancel()
			for i in boards.size():
				boards[i].enamel = index == 0
				boards[i].seed_value = -1
				if not snapshot.is_empty():
					boards[i].set_snapshot(snapshot[["reality","dream"][i]],int(snapshot.seed))

func _process(delta: float) -> void:
	if ambient and view != 2:
		clock += minf(.09,delta)
		scenery.animate(clock)
		river.animate(clock)
	if playing and operation.is_empty():
		countdown -= delta
		if countdown <= 0: send("step",{})
	for i in hosts.size():
		if not snapshot.is_empty():
			var host = hosts[i]
			var before: bool = host.planted if i == 1 else is_instance_valid(host.carried)
			host.perform(clock,delta,not playing and operation.is_empty(),view==2 or not ambient,snapshot[["reality","dream"][i]])
			var contact: bool = host.planted if i == 1 else is_instance_valid(host.carried)
			if audio_on and contact and not before:
				bell.global_position = boards[i].global_position + Vector3.UP*1.3
				bell.pitch_scale = 1.23 if i == 0 else .72
				bell.play()

func _input(event: InputEvent) -> void:
	if not event is InputEventKey or not event.pressed or event.echo: return
	if event.alt_pressed or event.ctrl_pressed or event.meta_pressed:
		return
	for selector: OptionButton in hud.selectors.values():
		if selector.get_popup().visible: return
	match event.keycode:
		KEY_SPACE: command("Play")
		KEY_RIGHT: command("Step")
		KEY_R: command("Replay")
		KEY_N: command("New map")
		_: return
	get_viewport().set_input_as_handled()
