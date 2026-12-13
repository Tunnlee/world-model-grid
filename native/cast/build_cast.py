"""Build the two original articulated visitors. Run in Blender's background Python."""

from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent
TAU = 2 * pi


def point(x, y, z):
    # Author in Godot's Y-up space. glTF export converts from Blender's Z-up.
    return Vector((x, -z, y))


def material(name, color, metallic=0.0, roughness=0.42):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


class Sculpt:
    """Batch disconnected pieces on the same moving joint into one indexed mesh."""

    def __init__(self, name, parent=None, at=(0, 0, 0)):
        self.node = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(self.node)
        self.node.parent = parent.node if parent else None
        self.node.location = point(*at)
        self.vertices = []
        self.faces = []
        self.indices = []
        self.palette = []

    def surface(self, rings, mat):
        if mat not in self.palette:
            self.palette.append(mat)
        index = self.palette.index(mat)
        start = len(self.vertices)
        count = len(rings[0])
        for ring in rings:
            self.vertices.extend(point(*v) for v in ring)
        for i in range(len(rings) - 1):
            for j in range(count):
                a = start + i * count + j
                b = start + i * count + (j + 1) % count
                self.faces.append((a, a + count, b + count, b))
                self.indices.append(index)

    def lathe(self, sections, mat, count=36, flutes=0, depth=0):
        rings = []
        for y, rx, rz, z in sections:
            ring = []
            for j in range(count):
                a = j * TAU / count
                k = 1 + depth * cos(a * flutes)
                ring.append((rx * cos(a) * k, y, z + rz * sin(a) * k))
            rings.append(ring)
        self.surface(rings, mat)

    def oval(self, pos, radii, mat, count=18, lat=10):
        x, y, z = pos
        rx, ry, rz = radii
        rings = []
        for i in range(lat + 1):
            a = -pi / 2 + pi * i / lat
            rings.append(
                [
                    (
                        x + rx * cos(a) * cos(j * TAU / count),
                        y + ry * sin(a),
                        z + rz * cos(a) * sin(j * TAU / count),
                    )
                    for j in range(count)
                ]
            )
        self.surface(rings, mat)

    def cord(self, path, radius, mat, sides=9):
        # Continuous piping follows garments and facial expressions in local space.
        positions = [Vector(p) for p in path]
        rings = []
        for i, pos in enumerate(positions):
            tangent = (
                positions[min(i + 1, len(path) - 1)] - positions[max(i - 1, 0)]
            ).normalized()
            normal = tangent.cross(Vector((0, 0, 1)))
            if normal.length < 0.01:
                normal = tangent.cross(Vector((0, 1, 0)))
            normal.normalize()
            other = normal.cross(tangent).normalized()
            rings.append(
                [
                    pos
                    + radius
                    * (cos(j * TAU / sides) * normal + sin(j * TAU / sides) * other)
                    for j in range(sides)
                ]
            )
        self.surface(rings, mat)

    def finish(self):
        if not self.vertices:
            return
        mesh = bpy.data.meshes.new(self.node.name + " geometry")
        mesh.from_pydata(self.vertices, [], self.faces)
        for mat in self.palette:
            mesh.materials.append(mat)
        for face, index in zip(mesh.polygons, self.indices):
            face.material_index = index
            face.use_smooth = True
        mesh.update()
        obj = bpy.data.objects.new(self.node.name + " geometry", mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = self.node


def build(bottle):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    pieces = []

    def joint(name, parent=None, at=(0, 0, 0)):
        item = Sculpt(name, parent, at)
        pieces.append(item)
        return item

    fabric = material("Peacock wool", (0.032, 0.155, 0.179), 0.06, 0.57)
    trim = material("Champagne brass", (0.84, 0.48, 0.145), 0.67, 0.26)
    ivory = material("Ivory kid gloves", (0.91, 0.765, 0.525), 0.025, 0.43)
    ink = material("Espresso lacquer", (0.041, 0.019, 0.028), 0.23, 0.36)
    eye = material("Porcelain", (0.98, 0.922, 0.774), 0.06, 0.23)
    skin = material("Warm painted porcelain", (0.76, 0.398, 0.234), 0.035, 0.48)
    blush = material("Rosewood", (0.48, 0.082, 0.083), 0.04, 0.40)
    berry = material("Mulberry satin", (0.36, 0.036, 0.091), 0.22, 0.32)
    glass = material("Viridian soda glass", (0.066, 0.406, 0.233), 0.4, 0.16)
    teal = material("Cyan glass inset", (0.18, 0.67, 0.536), 0.4, 0.18)
    dark = material("Petrol patent leather", (0.032, 0.047, 0.065), 0.36, 0.28)

    root = joint("CastRoot")
    hip_h = 0.78 if bottle else 0.98
    torso = joint("Torso", root, (0, hip_h, 0))
    if bottle:
        torso.lathe(
            [
                (0, 0.34, 0.32, 0),
                (0.04, 0.47, 0.41, 0),
                (0.14, 0.55, 0.47, 0),
                (0.45, 0.60, 0.5, 0),
                (1.1, 0.597, 0.50, 0),
                (1.26, 0.55, 0.46, 0),
                (1.40, 0.43, 0.37, 0),
                (1.48, 0.325, 0.30, 0),
                (1.51, 0.24, 0.23, 0),
            ],
            glass,
            48,
            12,
            0.018,
        )
        torso.lathe(
            [
                (0.23, 0.56, 0.478, 0),
                (0.27, 0.6, 0.50, 0),
                (0.77, 0.62, 0.525, 0),
                (0.81, 0.595, 0.505, 0),
            ],
            berry,
            48,
        )
        for y, rx, rz in [(0.23, 0.585, 0.49), (0.77, 0.62, 0.526), (0.12, 0.55, 0.47)]:
            torso.lathe(
                [(y, rx, rz, 0), (y + 0.026, rx + 0.006, rz + 0.006, 0)], trim, 48
            )
        for side in (-1, 1):
            torso.cord(
                [(side * 0.45, 0.69, 0.37), (side * 0.29, 0.62, 0.47), (0, 0.44, 0.54)],
                0.022,
                trim,
            )
            torso.cord(
                [(side * 0.37, 0.44, 0.42), (side * 0.20, 0.39, 0.5), (0, 0.32, 0.53)],
                0.012,
                trim,
            )
        torso.oval((0, 0.62, 0.53), (0.09, 0.11, 0.025), ivory)
        head = joint("Head", torso, (0, 1.38, 0))
        head.lathe(
            [
                (-0.15, 0.48, 0.415, 0),
                (-0.06, 0.49, 0.43, 0),
                (0.08, 0.43, 0.38, 0),
                (0.28, 0.32, 0.29, 0),
                (0.53, 0.25, 0.22, 0),
                (0.67, 0.24, 0.22, 0),
                (0.72, 0.29, 0.25, 0),
                (0.8, 0.26, 0.24, 0),
            ],
            glass,
            40,
        )
        head.lathe(
            [
                (0.68, 0.30, 0.27, 0),
                (0.71, 0.33, 0.30, 0),
                (0.8, 0.33, 0.30, 0),
                (0.85, 0.29, 0.26, 0),
                (0.86, 0.01, 0.01, 0),
            ],
            trim,
            64,
            16,
            0.055,
        )
        head.lathe([(0.49, 0.252, 0.234, 0), (0.52, 0.26, 0.24, 0)], teal)
        head.cord(
            [
                (-0.22, -0.05, 0.345),
                (-0.11, -0.113, 0.42),
                (0.015, -0.13, 0.438),
                (0.14, -0.1, 0.40),
                (0.24, -0.022, 0.325),
            ],
            0.022,
            ink,
        )
        head.oval((0, 0.055, 0.414), (0.09, 0.065, 0.08), teal)
    else:
        torso.lathe(
            [
                (-0.27, 0.32, 0.21, -0.015),
                (-0.24, 0.34, 0.22, 0),
                (0.04, 0.255, 0.17, 0),
                (0.23, 0.205, 0.155, 0),
                (0.49, 0.27, 0.185, 0),
                (0.58, 0.31, 0.169, 0),
                (0.65, 0.20, 0.12, 0),
                (0.67, 0.12, 0.105, 0),
            ],
            fabric,
            32,
        )
        torso.lathe(
            [
                (-0.50, 0.35, 0.22, -0.018),
                (-0.48, 0.354, 0.22, 0),
                (-0.08, 0.295, 0.19, 0),
                (-0.02, 0.23, 0.16, 0),
            ],
            dark,
            32,
            8,
            0.045,
        )
        torso.lathe([(0.14, 0.231, 0.17, 0), (0.165, 0.23, 0.17, 0)], trim)
        torso.lathe([(0.605, 0.166, 0.127, 0), (0.7, 0.133, 0.116, 0)], ivory)
        for side in (-1, 1):
            torso.cord(
                [
                    (side * 0.155, 0.632, 0.096),
                    (side * 0.247, 0.50, 0.094),
                    (side * 0.14, 0.48, 0.164),
                    (side * 0.17, 0.44, 0.157),
                    (side * 0.015, 0.27, 0.16),
                ],
                0.018,
                trim,
            )
            torso.oval((side * 0.09, 0.32, 0.16), (0.022, 0.021, 0.014), trim)
            torso.oval((side * 0.09, 0.22, 0.165), (0.022, 0.021, 0.014), trim)
            torso.cord(
                [(side * 0.15, 0.07, 0.145), (side * 0.25, 0.09, 0.095)], 0.013, ivory
            )
        torso.oval((0, 0.588, 0.147), (0.069, 0.045, 0.042), berry)
        head = joint("Head", torso, (0, 0.68, 0))
        head.oval((0, 0.16, 0), (0.194, 0.23, 0.167), skin, 28, 14)
        head.oval((0, 0.2, -0.044), (0.207, 0.234, 0.171), ink, 24, 14)
        head.oval((0, 0.145, 0.161), (0.04, 0.045, 0.047), skin)
        head.oval((0, 0.16, -0.203), (0.13, 0.128, 0.102), ink)
        for side in (-1, 1):
            head.oval((side * 0.178, 0.166, 0.012), (0.036, 0.06, 0.045), skin)
            head.oval((side * 0.193, 0.119, 0.035), (0.02, 0.028, 0.02), trim)
            head.oval((side * 0.139, 0.104, 0.112), (0.033, 0.012, 0.012), skin)
            head.cord(
                [
                    (side * 0.178, 0.30, 0.04),
                    (side * 0.145, 0.28, 0.112),
                    (side * 0.110, 0.276, 0.149),
                    (side * 0.064, 0.258, 0.161),
                ],
                0.026,
                ink,
            )
        head.cord(
            [
                (-0.065, 0.081, 0.14),
                (-0.023, 0.073, 0.151),
                (0.01, 0.076, 0.157),
                (0.058, 0.089, 0.143),
            ],
            0.009,
            blush,
        )
        head.lathe(
            [
                (0.292, 0.215, 0.18, 0),
                (0.318, 0.22, 0.177, 0),
                (0.331, 0.20, 0.16, 0),
                (0.415, 0.184, 0.154, -0.008),
                (0.433, 0.148, 0.13, -0.011),
                (0.441, 0.001, 0.001, -0.014),
            ],
            fabric,
        )
        head.lathe([(0.322, 0.209, 0.17, 0), (0.343, 0.204, 0.165, 0)], trim)
        head.oval((0, 0.369, 0.15), (0.04, 0.043, 0.012), trim)
    # Eye assemblies remain independent joints for gaze, blinks, and brows.
    for side, suffix in [(-1, "L"), (1, "R")]:
        eye_pos = (
            (side * 0.173, 0.188, 0.306) if bottle else (side * 0.078, 0.202, 0.145)
        )
        eyes = joint("Eye" + suffix, head, eye_pos)
        eyes.oval(
            (0, 0, 0), (0.154, 0.181, 0.10) if bottle else (0.063, 0.042, 0.026), ink
        )
        eyes.oval(
            (0, -0.008, 0.013) if bottle else (0, -0.003, 0.006),
            (0.144, 0.165, 0.101) if bottle else (0.057, 0.035, 0.026),
            eye,
        )
        pupil = joint(
            "Pupil" + suffix, eyes, (0, -0.012, 0.108) if bottle else (0, 0, 0.030)
        )
        pupil.oval(
            (0, 0, 0), (0.063, 0.083, 0.022) if bottle else (0.025, 0.03, 0.008), ink
        )
        pupil.oval(
            (-0.018, 0.03, 0.016) if bottle else (-0.008, 0.009, 0.006),
            (0.022, 0.024, 0.012) if bottle else (0.009, 0.010, 0.003),
            eye,
        )
        brow = joint(
            "Brow" + suffix, eyes, (0, 0.157, 0.019) if bottle else (0, 0.046, 0.003)
        )
        width = 0.143 if bottle else 0.062
        brow.cord(
            [
                (-width, 0, 0),
                (0, 0.017, 0.035 if bottle else 0.011),
                (width, 0.005, -0.003),
            ],
            0.027 if bottle else 0.012,
            ink,
        )
        # Separate upper and lower arm nodes have true elbow and wrist pivots.
        upper_len = 0.72 if bottle else 0.394
        lower_len = 0.68 if bottle else 0.383
        arm = joint(
            "Arm" + suffix,
            torso,
            (side * (0.515 if bottle else 0.276), 0.995 if bottle else 0.544, 0.015),
        )
        arm.oval(
            (0, -0.035, 0),
            (0.157, 0.142, 0.14) if bottle else (0.115, 0.12, 0.105),
            trim if bottle else fabric,
        )
        a = 0.102
        arm.lathe(
            [
                (-upper_len, 0.069, 0.067, 0),
                (-upper_len + 0.08, a * 0.85, a * 0.85, 0),
                (-0.10, a, a, 0),
                (-0.03, a * 0.95, a * 0.95, 0),
            ],
            dark if bottle else fabric,
        )
        elbow = joint("Elbow" + suffix, arm, (0, -upper_len, 0))
        elbow.oval((0, 0, 0), (0.082, 0.084, 0.079), dark if bottle else fabric)
        elbow.lathe(
            [
                (-lower_len, 0.074, 0.069, 0),
                (-lower_len + 0.09, 0.080, 0.076, 0),
                (-0.07, 0.084, 0.073, 0),
                (0, 0.078, 0.074, 0),
            ],
            dark if bottle else fabric,
        )
        elbow.lathe(
            [
                (-lower_len + 0.009, 0.086, 0.082, 0),
                (-lower_len + 0.047, 0.085, 0.081, 0),
            ],
            trim,
        )
        glove = joint("Wrist" + suffix, elbow, (0, -lower_len, 0))
        palm = 0.124 if bottle else 0.083
        glove.oval((0, -0.046, 0.005), (palm, palm * 1.04, palm * 0.7), ivory)
        fingers = joint("Fingers" + suffix, glove, (0, -palm * 0.83, 0.007))
        for j in range(4):
            fx = (j - 1.5) * palm * 0.39
            reach = (1 - abs(j - 1.45) * 0.17) * palm
            fingers.cord(
                [
                    (fx, 0, 0),
                    (fx * 1.12, -reach * 0.57, 0.014),
                    (fx * 1.06, -reach, 0.035),
                ],
                palm * 0.215,
                ivory,
            )
            fingers.oval((fx * 1.06, -reach, 0.035), (palm * 0.215,) * 3, ivory, 10, 6)
        glove.cord(
            [
                (side * palm * 0.75, -0.04, 0.01),
                (side * palm * 1.23, -0.08, 0.04),
                (side * palm * 1.21, -0.108, 0.064),
            ],
            palm * 0.29,
            ivory,
        )
        thigh_len = 0.38 if bottle else 0.466
        shin_len = 0.31 if bottle else 0.421
        thigh = joint(
            "Thigh" + suffix, root, (side * (0.272 if bottle else 0.122), hip_h, 0)
        )
        thigh.lathe(
            [
                (-thigh_len, 0.068, 0.072, 0),
                (-thigh_len * 0.38, 0.101, 0.11, 0),
                (0, 0.106, 0.111, 0),
            ],
            dark,
        )
        shin = joint("Shin" + suffix, thigh, (0, -thigh_len, 0))
        shin.oval((0, 0, 0), (0.075, 0.082, 0.075), dark)
        shin.lathe(
            [
                (-shin_len, 0.055, 0.061, 0),
                (-0.13, 0.082, 0.082, -0.008),
                (0, 0.066, 0.067, 0),
            ],
            dark,
        )
        shoe = joint("Shoe" + suffix, shin, (0, -shin_len, 0))
        shoe.oval(
            (0, -0.014, 0.077),
            (0.126, 0.083, 0.216) if bottle else (0.083, 0.072, 0.148),
            berry if bottle else ink,
        )
        shoe.oval(
            (0, -0.054, 0.09),
            (0.126, 0.034, 0.217) if bottle else (0.083, 0.033, 0.151),
            dark,
        )
        shoe.oval(
            (0, 0.028, 0.13),
            (0.067, 0.018, 0.039) if bottle else (0.048, 0.013, 0.027),
            trim,
        )

    for piece in pieces:
        piece.finish()
    name = "soda_observer" if bottle else "hotel_concierge"
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (name + ".glb")),
        export_format="GLB",
        export_yup=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )


for is_bottle in (False, True):
    build(is_bottle)
