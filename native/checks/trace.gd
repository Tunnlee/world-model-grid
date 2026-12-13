extends SceneTree

# Each line returned to the Python verifier contains a snapshot consumed by the
# native client. Verify its row/column mapping against the live scene as well.
var scene

func _initialize() -> void:
	call_deferred("run")

func check(ok: bool, message: String) -> void:
	if not ok:
		printerr(message)
		quit(1)
		assert(ok,message)

func settled() -> void:
	var limit := Time.get_ticks_msec()+18000
	while not scene.operation.is_empty() and Time.get_ticks_msec()<limit:
		await process_frame
	check(scene.operation.is_empty() and not scene.hud.message.visible,"HTTP request failed or timed out")

func verify_grid() -> void:
	for i in 2:
		var board = scene.boards[i]
		var grid: Array = scene.snapshot[["reality","dream"][i]].grid
		var count := 0
		for row in 8:
			for col in 8:
				var node: Node3D = board.entity_at(row,col)
				var code := int(grid[row][col])
				check((node != null) == (code!=0),"Native occupancy differs from snapshot")
				if node:
					check(node.position.is_equal_approx(board.cell_position(row,col)),"Cell center differs")
					check(board.codes[Vector2i(col,row)] == code,"Entity type differs")
					count += 1
		check(count == board.figures.size(),"Unexpected native entity")
	print("STATE ",JSON.stringify(scene.snapshot,"",true,true))

func press_key(code: Key) -> void:
	var event := InputEventKey.new()
	event.keycode = code
	event.pressed = true
	root.push_input(event)
	event = event.duplicate()
	event.pressed = false
	root.push_input(event)

func verify_controls() -> void:
	var first: Dictionary = scene.snapshot
	scene.hud.buttons.Replay.grab_focus()
	press_key(KEY_RIGHT)
	await settled()
	check(scene.snapshot.reality.step == 1, "Step did not advance Reality")
	press_key(KEY_R)
	await settled()
	check(scene.snapshot.seed == first.seed and scene.snapshot.reality == first.reality and scene.snapshot.dream == first.dream, "Replay did not restore the initial worlds")
	scene.command("New map")
	await settled()
	var map_seed := int(scene.snapshot.seed)
	check(map_seed == scene.expected_seed and scene.snapshot.reality.step == 0, "New map failed to reset")
	scene.option("Mode",1)
	await settled()
	check(int(scene.snapshot.seed) == map_seed and scene.snapshot.mode == "synchronized", "Changing mode did not keep the seed")

func run() -> void:
	scene = load("res://salon.tscn").instantiate()
	root.add_child(scene)
	await settled()
	scene.set_view(2)
	await verify_controls()
	for seed_id in [0,42]:
		for mode in ["independent","synchronized"]:
			scene.expected_seed = seed_id
			scene.expected_mode = mode
			scene.send("reset",{"seed":seed_id,"mode":mode})
			await settled()
			verify_grid()
			for n in 100:
				if scene.snapshot.reality.status!="running" and scene.snapshot.dream.status!="running": break
				scene.command("Step")
				await settled()
				verify_grid()
	quit()
