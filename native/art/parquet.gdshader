shader_type spatial;
uniform vec4 stone : source_color = vec4(.12,.20,.18,1);
uniform vec4 inlay : source_color = vec4(.68,.50,.31,1);
uniform float dream = 0.0;
varying vec3 place;
void vertex() {place = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz;}
void fragment() {
	vec2 p=place.xz;
	float grain=sin(p.x*4.7+p.y*2.1+1.5*sin(p.y*3.0)+.8*sin(p.x*6.0));
	float vein=pow(max(0.0,1.0-abs(grain)),12.0);
	vec2 diamonds=vec2(p.x+p.y,p.x-p.y)*.48;
	vec2 edge=abs(fract(diamonds+.5)-.5);
	float joint=1.0-smoothstep(.004,.016,min(edge.x,edge.y));
	float radial=abs(length(p-vec2(sign(p.x)*3.05,0.0))-3.0);
	float band=1.0-smoothstep(.013,.033,min(radial,abs(radial-.14)));
	float curl=sin(length(p*vec2(.35,.82))*3.1 + sin(p.y*.65));
	ALBEDO=mix(stone.rgb*(.85+.15*grain),inlay.rgb,.14*vein+.30*joint+.55*band+dream*.065*curl);
	METALLIC=.30; ROUGHNESS=.34+.14*grain;
}
