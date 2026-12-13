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

func run() -> void:
	scene = load("res://salon.tscn").instantiate()
	root.add_child(scene)
	await settled()
	scene.set_view(2)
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
