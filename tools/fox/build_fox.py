"""Build the fox head in Blender.

Run inside Blender (Scripting tab, or through the Blender MCP add-on). It
rebuilds everything in a scene called "Fox" from scratch each time, so the
shape is edited here rather than by hand.

The head is a low-poly cage: rings of 12 points lofted from the back of the
skull to the tip of the snout, with the ears and cheek fur extruded from it,
smoothed by a subdivision modifier. Colour is assigned per cage face, so the
boundaries follow the topology.

Coordinates below are in the site's space (x right, y up, z towards the
viewer), in "head units" where the skull is about one unit in radius. P()
converts to Blender's (z up, -y forward); the glTF exporter converts back.
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

SCENE = "Fox"
SUBDIVISIONS = 2

ORANGE, CREAM, DARK, MOUTH, BLACK, PINK, WHITE = range(7)
COLOURS = {
    ORANGE: ("FoxOrange", (0.95, 0.47, 0.11)),
    CREAM: ("FoxCream", (1.0, 0.94, 0.85)),
    DARK: ("FoxDark", (0.23, 0.11, 0.06)),
    MOUTH: ("FoxMouth", (0.42, 0.12, 0.14)),
    BLACK: ("FoxBlack", (0.11, 0.08, 0.07)),
    PINK: ("FoxPink", (0.95, 0.40, 0.48)),
    WHITE: ("FoxWhite", (1.0, 1.0, 1.0)),
}


def P(x, y, z):
    return Vector((x, -z, y))


# Each ring: z, then seven (x, y) points from the top centre, down the right
# side, to the bottom centre. The left side is mirrored.
RINGS = [
    (-0.95, [(0, 0.35), (0.25, 0.30), (0.42, 0.10), (0.45, -0.12), (0.38, -0.35), (0.20, -0.50), (0, -0.55)]),
    (-0.70, [(0, 0.72), (0.45, 0.63), (0.76, 0.35), (0.85, -0.02), (0.74, -0.40), (0.42, -0.66), (0, -0.74)]),
    (-0.30, [(0, 0.92), (0.52, 0.82), (0.88, 0.50), (1.00, 0.02), (0.95, -0.42), (0.55, -0.78), (0, -0.86)]),
    (0.10, [(0, 0.95), (0.52, 0.85), (0.90, 0.50), (1.04, 0.00), (1.05, -0.45), (0.60, -0.82), (0, -0.88)]),
    (0.45, [(0, 0.88), (0.48, 0.78), (0.82, 0.42), (0.95, -0.02), (0.92, -0.45), (0.52, -0.78), (0, -0.84)]),
    # These two rings frame the eyes: the face between their second and third
    # points is a near-frontal panel that the eye socket is pressed into.
    (0.72, [(0, 0.64), (0.28, 0.57), (0.71, 0.35), (0.76, -0.05), (0.68, -0.42), (0.40, -0.66), (0, -0.70)]),
    (0.84, [(0, 0.22), (0.18, 0.10), (0.61, -0.07), (0.64, -0.20), (0.54, -0.40), (0.28, -0.52), (0, -0.54)]),
    (0.96, [(0, 0.10), (0.16, 0.06), (0.30, -0.04), (0.36, -0.20), (0.33, -0.34), (0.20, -0.43), (0, -0.45)]),
    (1.20, [(0, -0.10), (0.12, -0.12), (0.22, -0.19), (0.26, -0.28), (0.23, -0.37), (0.13, -0.42), (0, -0.43)]),
    (1.42, [(0, -0.20), (0.08, -0.21), (0.14, -0.25), (0.16, -0.30), (0.14, -0.36), (0.08, -0.40), (0, -0.41)]),
]
# Ring spans from here forward are the snout.
SNOUT_FROM = 7
BACK_TIP = (0, -0.10, -1.06)
FRONT_TIP = (0, -0.31, 1.50)

# Extrusions from cage faces on the right side (mirrored for the left). A
# face is (ring span, segment): span k lies between ring k and k+1, segment s
# between ring points s and s+1. Each step is (centre, scale of the starting
# face about that centre).
EAR = (2, 1), [
    ((0.69, 0.97, -0.10), (2.05, 0.40, 0.75)),
    ((0.78, 1.30, -0.13), (1.40, 0.28, 0.52)),
    ((0.90, 1.74, -0.17), (0.10, 0.04, 0.12)),
]
# The front of each ear is inset by this much to leave an orange rim around
# the dark inside, which is pressed in slightly.
EAR_RIM = 0.07
EAR_HOLLOW = 0.05
TUFTS = [
    ((2, 3), [((1.28, -0.14, -0.12), (0.65, 0.65, 0.65)), ((1.55, 0.0, -0.22), (0.1, 0.1, 0.1))]),
    ((3, 3), [((1.25, -0.32, 0.20), (0.65, 0.65, 0.65)), ((1.55, -0.42, 0.10), (0.1, 0.1, 0.1))]),
    ((2, 4), [((1.10, -0.72, -0.10), (0.65, 0.65, 0.65)), ((1.36, -1.0, -0.16), (0.1, 0.1, 0.1))]),
]

# Lower jaw: rings of (z, half width, top y, bottom y), hinged at JAW_PIVOT.
# The jaw is smaller than the snout all round, so with the mouth closed it is
# hidden inside the snout and the head reads as one form. Opening the mouth
# swings it down out of the snout's underside.
JAW_PIVOT = (0, -0.40, 0.45)
JAW_RINGS = [
    (0.55, 0.28, -0.24, -0.50),
    (0.96, 0.23, -0.24, -0.395),
    (1.18, 0.15, -0.25, -0.38),
    (1.30, 0.09, -0.27, -0.37),
]
JAW_TIP = (0, -0.32, 1.37)

# Each eye sits in a socket pressed into this cage face (right side).
EYE_FACE = (5, 1)
EYE_SOCKET_RIM = 0.045
EYE_SOCKET_DEPTH = 0.10
EYE_RADII = (0.14, 0.195, 0.075)
GLINTS = [((-0.032, 0.075, 0.058), (0.03, 0.038, 0.018)), ((0.036, -0.055, 0.06), (0.015, 0.017, 0.01))]

NOSE = ((0, -0.21, 1.47), (0.15, 0.11, 0.10))
TONGUE = ((0, -0.265, 0.96), (0.09, 0.022, 0.22))


def fox_scene():
    """The Fox scene, emptied of anything a previous run left in it."""
    scene = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    for obj in list(scene.collection.all_objects):
        data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if isinstance(data, bpy.types.Mesh) and data.users == 0:
            bpy.data.meshes.remove(data)
    return scene


def material(index):
    name, srgb = COLOURS[index]
    # COLOURS are written as they should look on screen; Blender wants linear.
    rgb = tuple(c**2.2 for c in srgb)
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1)
        bsdf.inputs["Roughness"].default_value = 0.25 if index == BLACK else 0.6
    return mat


def finish(scene, name, bm, subdivide=True):
    """Turn a bmesh into a smooth-shaded object with the fox materials."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for index in sorted(COLOURS):
        mesh.materials.append(material(index))
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    if subdivide:
        mod = obj.modifiers.new("Subdivision", "SUBSURF")
        mod.levels = SUBDIVISIONS
        mod.render_levels = SUBDIVISIONS
    return obj


def extrude(bm, face, steps, sign, tag=None):
    """Pull `face` out through `steps`; returns the side faces of each step.

    With `tag`, the new vertices are marked (1 right, 2 left) in that layer.
    """
    centre = face.calc_center_median()
    base = [(v.co.copy(), v.co - centre) for v in face.verts]
    sides = []
    for (cx, cy, cz), (sx, sy, sz) in steps:
        face = bmesh.ops.extrude_discrete_faces(bm, faces=[face])["faces"][0]
        target = P(sign * cx, cy, cz)
        moved = []
        for v in face.verts:
            # The new face starts exactly where the old one was.
            _, offset = min(base, key=lambda b: (b[0] - v.co).length_squared)
            v.co = target + Vector((offset.x * sx, offset.y * sz, offset.z * sy))
            if tag is not None:
                v[tag] = 1 if sign == 1 else 2
            moved.append((v.co.copy(), offset))
        base = moved
        ring = {f for e in face.edges for f in e.link_faces if f is not face}
        sides.append(list(ring))
    return face, sides


def build_head(scene):
    bm = bmesh.new()
    ear_layer = bm.verts.layers.int.new("ear")
    rows = []
    for z, points in RINGS:
        row = []
        for j in range(12):
            x, y = points[j] if j <= 6 else points[12 - j]
            row.append(bm.verts.new(P(x if j <= 6 else -x, y, z)))
        rows.append(row)

    def segment(j):
        """(right-side segment number, which side) for the face after point j."""
        return (j, 1) if j < 6 else (11 - j, -1)

    quads = {}
    for k in range(len(rows) - 1):
        for j in range(12):
            a, b = rows[k][j], rows[k][(j + 1) % 12]
            c, d = rows[k + 1][(j + 1) % 12], rows[k + 1][j]
            face = bm.faces.new((a, b, c, d))
            s, _ = segment(j)
            # Cream cheeks and underside from the ears forward; on the snout,
            # cream everywhere but a strip along the top.
            if k >= SNOUT_FROM:
                face.material_index = CREAM if s >= 1 else ORANGE
            elif k == SNOUT_FROM - 1 and s >= 2:
                face.material_index = CREAM
            elif k >= 2 and s >= 3:
                face.material_index = CREAM
            quads[(k, j)] = face

    back = bm.verts.new(P(*BACK_TIP))
    front = bm.verts.new(P(*FRONT_TIP))
    for j in range(12):
        bm.faces.new((rows[0][(j + 1) % 12], rows[0][j], back))
        face = bm.faces.new((rows[-1][j], rows[-1][(j + 1) % 12], front))
        face.material_index = CREAM

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    sockets = {}
    for sign in (1, -1):
        def at(key):
            k, s = key
            return quads[(k, s if sign == 1 else 11 - s)]

        # Eye socket: inset the eye panel and press the middle in.
        socket = at(EYE_FACE)
        bmesh.ops.inset_individual(
            bm, faces=[socket], thickness=EYE_SOCKET_RIM, depth=-EYE_SOCKET_DEPTH
        )
        sockets[sign] = socket

        base = set(at(EAR[0]).verts)
        _, sides = extrude(bm, at(EAR[0]), EAR[1], sign, tag=ear_layer)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.normal_update()
        # The whole front of the ear is dark inside an orange rim.
        front = [f for ring in sides for f in ring if f.normal.y < -0.4]
        rim = bmesh.ops.inset_region(
            bm, faces=front, thickness=EAR_RIM, depth=-EAR_HOLLOW,
            use_boundary=True, use_even_offset=True,
        )["faces"]
        for face in front:
            face.material_index = DARK
        for face in front + rim:
            for v in face.verts:
                if v not in base:
                    v[ear_layer] = 1 if sign == 1 else 2

        for key, steps in TUFTS:
            tip, sides = extrude(bm, at(key), steps, sign)
            for face in [tip] + [f for ring in sides for f in ring]:
                face.material_index = CREAM

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    anchors = {
        sign: (face.calc_center_median(), face.normal.copy())
        for sign, face in sockets.items()
    }
    head = finish(scene, "FoxHead", bm)
    add_ear_keys(head)
    return head, anchors


# Ears hinge about this point (right ear; mirrored for the left).
EAR_PIVOT = (0.70, 0.68, -0.10)
# Each key is the pose at this many radians; the site scales it from there.
EAR_KEY_ANGLE = 0.5


def add_ear_keys(head):
    """Shape keys the site blends to move the ears."""
    mesh = head.data
    sides = [d.value for d in mesh.attributes["ear"].data]
    rest = [v.co.copy() for v in mesh.vertices]
    head.shape_key_add(name="Basis")

    def key(name, turn):
        block = head.shape_key_add(name=name)
        # New keys can start switched on; the rest pose is all keys off.
        block.value = 0.0
        for i, side in enumerate(sides):
            if not side:
                continue
            sign = 1 if side == 1 else -1
            matrix = turn(sign)
            if matrix is None:
                continue
            pivot = P(sign * EAR_PIVOT[0], EAR_PIVOT[1], EAR_PIVOT[2])
            block.data[i].co = pivot + matrix @ (rest[i] - pivot)

    # Folded back, away from the viewer.
    key("EarsBack", lambda sign: Matrix.Rotation(-EAR_KEY_ANGLE, 3, "X"))
    # Splayed outwards.
    key("EarsSpread", lambda sign: Matrix.Rotation(sign * EAR_KEY_ANGLE, 3, "Y"))
    # The left ear alone pricked upright.
    key("EarCockL", lambda sign: Matrix.Rotation(EAR_KEY_ANGLE, 3, "Y") if sign == -1 else None)


def build_jaw(scene):
    bm = bmesh.new()
    pivot = P(*JAW_PIVOT)
    rows = []
    for z, w, top, bottom in JAW_RINGS:
        half = [(0, top), (w * 0.85, top), (w, top - 0.03), (w * 0.6, bottom), (0, bottom)]
        row = []
        for j in range(8):
            x, y = half[j] if j <= 4 else half[8 - j]
            row.append(bm.verts.new(P(x if j <= 4 else -x, y, z) - pivot))
        rows.append(row)
    for k in range(len(rows) - 1):
        for j in range(8):
            a, b = rows[k][j], rows[k][(j + 1) % 8]
            c, d = rows[k + 1][(j + 1) % 8], rows[k + 1][j]
            bm.faces.new((a, b, c, d)).material_index = CREAM
    tip = bm.verts.new(P(*JAW_TIP) - pivot)
    bm.faces.new(rows[0][::-1]).material_index = CREAM
    for j in range(8):
        bm.faces.new((rows[-1][j], rows[-1][(j + 1) % 8], tip)).material_index = CREAM

    jaw = finish(scene, "FoxJaw", bm)
    jaw.location = pivot
    return jaw


def build_ball(scene, name, placement, colour, origin=(0, 0, 0)):
    (x, y, z), (rx, ry, rz) = placement
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * rx, v.co.y * rz, v.co.z * ry))
    for face in bm.faces:
        face.material_index = colour
    obj = finish(scene, name, bm, subdivide=False)
    obj.location = P(x, y, z) - P(*origin)
    return obj


def build_eye(scene, head, name, anchor):
    """A glossy oval resting in the bottom of its socket."""
    centre, normal = anchor
    depsgraph = scene.view_layers[0].depsgraph
    depsgraph.update()
    smooth = head.evaluated_get(depsgraph)
    hit, location, _, _ = smooth.ray_cast(centre + normal, -normal)
    if not hit:
        raise RuntimeError("eye ray missed the head")
    eye = build_ball(scene, name, ((0, 0, 0), EYE_RADII), BLACK)
    eye.location = location + normal * 0.02
    # Follow the socket, but turned a little more towards the viewer.
    facing = (normal + Vector((0, -1, 0))).normalized()
    eye.rotation_euler = facing.to_track_quat("-Y", "Z").to_euler()
    for i, (offset, size) in enumerate(GLINTS):
        glint = build_ball(scene, f"{name}Glint{i}", (offset, size), WHITE)
        glint.parent = eye
    eye.parent = head
    return eye


def build():
    scene = fox_scene()
    head, sockets = build_head(scene)
    jaw = build_jaw(scene)
    nose = build_ball(scene, "FoxNose", NOSE, BLACK)
    tongue = build_ball(scene, "FoxTongue", TONGUE, PINK, origin=JAW_PIVOT)
    jaw.parent = head
    nose.parent = head
    tongue.parent = jaw
    scene.view_layers[0].update()
    build_eye(scene, head, "FoxEyeL", sockets[-1])
    build_eye(scene, head, "FoxEyeR", sockets[1])
    return scene


def preview(scene, directory, size=480):
    """Render front, three-quarter and side views; returns the file paths."""
    camera = scene.objects.get("PreviewCamera")
    if camera is None:
        camera = bpy.data.objects.new("PreviewCamera", bpy.data.cameras.new("PreviewCamera"))
        scene.collection.objects.link(camera)
        sun = bpy.data.objects.new("PreviewSun", bpy.data.lights.new("PreviewSun", "SUN"))
        sun.data.energy = 2
        sun.rotation_euler = (math.radians(50), 0, math.radians(25))
        scene.collection.objects.link(sun)
    camera.data.lens = 85
    scene.camera = camera

    world = bpy.data.worlds.get("FoxWorld") or bpy.data.worlds.new("FoxWorld")
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    if background:
        background.inputs["Color"].default_value = (1.0, 0.93, 0.85, 1)
        background.inputs["Strength"].default_value = 0.6
    scene.world = world

    scene.view_settings.view_transform = "Standard"
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    target = P(0, 0.15, 0.1)
    views = {
        "front": P(0, 0.1, 1),
        "quarter": P(0.75, 0.25, 1),
        "side": P(1, 0.05, 0.05),
    }
    paths = []
    for name, direction in views.items():
        camera.location = target + direction.normalized() * 11
        camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{directory}/fox_{name}.png"
        bpy.ops.render.render(write_still=True, scene=scene.name)
        paths.append(scene.render.filepath)
    return paths


def icon(scene, directory, sizes=(192, 32, 16)):
    """Render a still of the fox on a clear background for the favicon.

    Writes fox_icon_<size>.png for each size and returns the paths. Run
    preview() first so the camera and lights exist.
    """
    camera = scene.objects["PreviewCamera"]
    scene.camera = camera
    target = P(0, 0.34, 0)
    camera.location = target + P(0.28, 0.12, 1).normalized() * 8.3
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()

    render = scene.render
    render.film_transparent = True
    render.image_settings.color_mode = "RGBA"
    render.resolution_x = render.resolution_y = 768
    render.filepath = f"{directory}/fox_icon.png"
    bpy.ops.render.render(write_still=True, scene=scene.name)
    render.film_transparent = False
    render.image_settings.color_mode = "RGB"

    paths = []
    for size in sizes:
        image = bpy.data.images.load(render.filepath, check_existing=False)
        image.scale(size, size)
        image.filepath_raw = f"{directory}/fox_icon_{size}.png"
        image.file_format = "PNG"
        image.save()
        paths.append(image.filepath_raw)
        bpy.data.images.remove(image)
    return paths


def bake_head(scene, head):
    """Apply the subdivision in place while keeping the shape keys.

    Blender's exporter cannot apply modifiers on a mesh with shape keys, so
    each key is evaluated through the modifier and rebuilt on the smooth mesh.
    """
    depsgraph = scene.view_layers[0].depsgraph
    keys = head.data.shape_keys.key_blocks
    names = [k.name for k in keys][1:]

    def evaluate(active):
        for k in keys:
            k.value = 1.0 if k.name == active else 0.0
        depsgraph.update()
        return head.evaluated_get(depsgraph)

    smooth = bpy.data.meshes.new_from_object(evaluate(None))
    shapes = {}
    for name in names:
        shapes[name] = [v.co.copy() for v in evaluate(name).data.vertices]
    for k in keys:
        k.value = 0.0

    old = head.data
    head.modifiers.clear()
    head.shape_key_clear()
    head.data = smooth
    bpy.data.meshes.remove(old)
    head.shape_key_add(name="Basis")
    for name, coords in shapes.items():
        block = head.shape_key_add(name=name)
        for i, co in enumerate(coords):
            block.data[i].co = co


def export(scene, path):
    """Write the fox as a .glb. Bakes the head, so rebuild afterwards."""
    bake_head(scene, scene.objects["FoxHead"])
    window = bpy.context.window
    window.scene = scene
    for obj in scene.objects:
        obj.select_set(obj.name.startswith("Fox"))
    wanted = dict(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        # Selected objects in other scenes would otherwise come along too.
        use_active_scene=True,
        export_apply=True,
        export_yup=True,
        export_morph=True,
        export_morph_normal=True,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    known = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    bpy.ops.export_scene.gltf(**{k: v for k, v in wanted.items() if k in known})
    return path
