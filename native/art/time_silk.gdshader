shader_type spatial;
render_mode cull_disabled, unshaded, depth_draw_never;
uniform float clock = 0.;
uniform float layer = 0.;
void vertex(){
	float o=sin(UV.y*19.+clock*.20+layer*.7);
	VERTEX.x+=o*.12+(UV.x-.5)*.13*sin(UV.y*28.-clock*.27);
	VERTEX.z+=.20*sin(UV.y*17.+UV.x*2.+clock*.31);
}
void fragment(){
	float y=UV.y; float u=UV.x;
	float s=u+.049*sin(y*30.+clock*.27+layer)+.025*sin(y*53.-clock*.19);
	float threads=pow(.5+.5*cos(6.2831*(s*14.+.11*sin(y*95.-clock*.91))),9.);
	float eddies=.5+.5*sin(y*48.-clock*.94+s*6.+layer);
	float bank=pow(abs(u*2.-1.),3.5);
	float rim=pow(1.-abs(u*2.-1.),.35);
	float wave=pow(max(0.,cos(y*18.-clock*.23)),14.)*pow(max(0.,cos(clock*.133)),5.);
	vec3 gold=vec3(1.,.60,.22);
	vec3 silver=vec3(.92,.88,.75);
	vec3 violet=vec3(.52,.32,.86);
	vec3 teal=vec3(.30,.72,.83);
	vec3 hue=mix(mix(gold,silver,u*.8),mix(violet,teal,.25+.6*eddies),smoothstep(.32,.75,u));
	ALBEDO=hue*(.44+.45*threads+.24*eddies+.56*wave);
	ALPHA=clamp(rim*(.12+.16*eddies+.59*threads+.25*bank+.2*wave),0.,.91);
}
