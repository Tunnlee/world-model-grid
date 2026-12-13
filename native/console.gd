extends CanvasLayer

signal command(verb: String)
signal option(key: String, value: int)
var readouts := []
var buttons := {}
var selectors := {}
var message := Label.new()
var seed_label := Label.new()

func tint_panel(fill: Color, edge: Color) -> StyleBoxFlat:
	var skin := StyleBoxFlat.new()
	skin.bg_color = fill
	skin.border_color = edge
	skin.border_width_top = 1
	skin.content_margin_left = 15
	skin.content_margin_right = 15
	skin.content_margin_top = 8
	skin.content_margin_bottom = 8
	return skin

func text(parent: Control, words: String, size: int, color: Color) -> Label:
	var label := Label.new()
	label.text = words
	label.add_theme_font_size_override("font_size",size)
	label.modulate = color
	parent.add_child(label)
	return label

func _ready() -> void:
	var paper := Color("f9e8c9")
	var gold := Color("ebbc77")
	var heading := PanelContainer.new()
	heading.add_theme_stylebox_override("panel",tint_panel(Color("131822df"),gold))
	add_child(heading)
	heading.position = Vector2(26,18)
	var mast := VBoxContainer.new()
	heading.add_child(mast)
	text(mast,"THE MIDNIGHT PREMIERE",14,gold)
	var title := text(mast,"The Beautiful Madness",30,paper)
	title.add_theme_font_override("font",preload("res://art/exhibition.ttf"))
	title.add_theme_constant_override("outline_size",5)
	title.add_theme_color_override("font_outline_color",Color("201e30"))
	var strip := PanelContainer.new()
	add_child(strip)
	strip.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	strip.grow_vertical = Control.GROW_DIRECTION_BEGIN
	strip.add_theme_stylebox_override("panel",tint_panel(Color("141521f4"),Color("b49462")))
	var stack := VBoxContainer.new()
	strip.add_child(stack)
	var readings := HBoxContainer.new()
	stack.add_child(readings)
	for side in ["Reality","Dream"]:
		var card := VBoxContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		readings.add_child(card)
		text(card,side.to_upper(),15, gold if side == "Reality" else Color("cab8ed"))
		readouts.append(text(card,"Connecting…",16,paper))
	var tools := HFlowContainer.new()
	tools.add_theme_constant_override("h_separation",7)
	stack.add_child(tools)
	for key in ["Play","Step","Replay","New map","Reconnect"]:
		var button := Button.new()
		button.text = key
		button.add_theme_stylebox_override("normal",tint_panel(Color("443b32") if key=="Play" else Color("262735"),Color("9f835d") if key=="Play" else Color("555062")))
		tools.add_child(button)
		button.pressed.connect(func(): command.emit(key))
		buttons[key] = button
		button.visible = key != "Reconnect"
	for spec in [["Speed",["0.5×","1×","2×","4×"],1],["Mode",["Independent","Synchronized"],0],["View",["Perspective","Side","Inspection","Reality close","Dream close"],0],["Detail",["Full","Light"],0],["Finish",["Enamel","Matte"],0]]:
		var picker := OptionButton.new()
		tools.add_child(picker)
		picker.tooltip_text = spec[0]
		picker.accessibility_name = spec[0]
		for label in spec[1]:
			picker.add_item(label)
		picker.select(spec[2])
		var key := str(spec[0])
		picker.item_selected.connect(func(index): option.emit(key,index))
		selectors[key] = picker
	for key in ["Ambience","Audio"]:
		var toggle := CheckButton.new()
		toggle.text = key
		toggle.button_pressed = key == "Ambience"
		tools.add_child(toggle)
		toggle.toggled.connect(func(enabled): option.emit(key,int(enabled)))
	seed_label.modulate = gold
	tools.add_child(seed_label)
	message.modulate = Color("ffe1ac")
	stack.add_child(message)
	message.hide()

func status(words: String, retry := false) -> void:
	buttons.Reconnect.visible = retry
	message.text = words
	message.visible = not words.is_empty()

func update(snapshot: Dictionary, playing: bool, pending: bool) -> void:
	var done := true
	if not snapshot.is_empty():
		seed_label.text = "  Seed %d" % int(snapshot.seed)
		selectors.Mode.select(int(snapshot.mode == "synchronized"))
		for i in 2:
			var world: Dictionary = snapshot[["reality","dream"][i]]
			done = done and world.status != "running"
			var action: String = "—" if world.action == null else ["↑","↓","←","→"][int(world.action)]
			var state := str(world.status).capitalize()
			if world.status == "running" and not playing:
				state = "Paused"
			elif world.status == "terminated" and i == 1:
				state = "Predicted termination"
			if i == 1:
				var birds := 0
				for row: Array in world.grid:
					birds += row.count(2)
				if birds != 1:
					state += " · %d birds" % birds
			if world.risk and world.status == "running":
				state += " · Risk"
			readouts[i].text = "%d/%d    %s    Reward %.2f    Total %.2f    %s" % [int(world.step),int(snapshot.limit),action,world.reward,world.total,state]
	buttons.Play.text = "Pause" if playing else "Play"
	buttons.Play.disabled = done or (pending and not playing)
	buttons.Step.disabled = pending or playing or done
	buttons.Replay.disabled = pending or snapshot.is_empty()
	buttons["New map"].disabled = buttons.Replay.disabled
	selectors.Mode.disabled = buttons.Replay.disabled
