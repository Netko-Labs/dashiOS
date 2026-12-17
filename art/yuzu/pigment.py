"""A key block and colour impressions. Surface pigment follows the mesh. Paper stays under the camera."""

import bpy
from studio import H, W, night, title


def channel(x):
    return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4


# Dark paper holds a little more blue. Already nocturnal prints need a gentler change.
density = {
    "tidepool": (0.81, 0.84, 0.88),
    "orchard": (0.62, 0.62, 0.62),
    "starfisher": (0.81, 0.83, 0.88),
    "cloud-ferry": (0.62, 0.62, 0.62),
    "maple-current": (0.617, 0.62, 0.642),
    "firefly-station": (0.84, 0.85, 0.91),
    "saffron-bath": (0.62, 0.62, 0.62),
}


def color(c):
    if isinstance(c, tuple):
        c = c[int(night)]
        coeff = (1, 1, 1)
    else:
        coeff = density[title] if night else (1, 1, 1)
    return (*[channel(int(c[2 * i : 2 * i + 2], 16) * coeff[i] / 255) for i in range(3)], 1)


class Tree:
    """Small Blender node helpers. Inputs are either values or output sockets."""

    def __init__(self, graph):
        self.g = graph
        self.heights = {}

    def connect(self, value, inp):
        if isinstance(value, bpy.types.NodeSocket):
            self.g.links.new(value, inp)
        elif value is not None:
            inp.default_value = value

    def node(self, kind, *args, depth=0, label="", **attrs):
        n = self.g.nodes.new("ShaderNode" + kind)
        n.label = label
        for k, v in attrs.items():
            setattr(n, k, v)
        for v, socket in zip(args, n.inputs):
            self.connect(v, socket)
        x = max(
            [v.node.location.x + v.node.width + 75 for v in args if isinstance(v, bpy.types.NodeSocket)]
            or [-1680 + depth * 220]
        )
        n.location = (x, self.heights.get(x, 260))
        self.heights[x] = n.location.y - 210 - 26 * min(9, len(n.inputs))
        return n

    def calc(self, op, *args):
        return self.node("Math", *args, operation=op).outputs[0]

    def plus(self, x, y):
        return self.calc("ADD", x, y)

    def mul(self, x, y):
        return self.calc("MULTIPLY", x, y)

    def mad(self, x, y, z):
        return self.calc("MULTIPLY_ADD", x, y, z)

    def vector(self, v, scale):
        return self.node("VectorMath", v, scale, operation="MULTIPLY").outputs[0]

    def axis(self, v, axis):
        return self.node("SeparateXYZ", v).outputs[axis]

    def noise(self, v, freq=1, detail=3, rough=0.63, distort=0):
        n = self.node("TexNoise", v, normalize=True)
        for k, value in [("Scale", freq), ("Detail", detail), ("Roughness", rough), ("Distortion", distort)]:
            n.inputs[k].default_value = value
        return n.outputs["Fac"]

    def ramp(self, v, stops, mode="LINEAR"):
        n = self.node("ValToRGB", v)
        r = n.color_ramp
        r.interpolation = mode
        r.elements.remove(r.elements[1])
        for i, (pos, c) in enumerate(stops):
            el = r.elements.new(pos) if i else r.elements[0]
            el.position = pos
            el.color = color(c) if isinstance(c, (str, tuple)) else (c, c, c, 1)
        return n.outputs[0]

    def blend(self, fac, a, b, op="MIX"):
        def arg(x):
            return color(x) if isinstance(x, (str, tuple)) else x

        return self.node("MixRGB", fac, arg(a), arg(b), blend_type=op).outputs[0]

    def band(self, v, minimum, maximum):
        n = self.node("MapRange", v, minimum, maximum, 0.0, 1.0, clamp=True)
        return n.outputs[0]


def paper_surface():
    g = bpy.data.node_groups.new("Washi • mulberry fibres", "ShaderNodeTree")
    g.interface.new_socket(name="Pigment", in_out="INPUT", socket_type="NodeSocketColor")
    g.interface.new_socket(name="Tooth", in_out="INPUT", socket_type="NodeSocketFloat")
    g.interface.new_socket(name="Impression", in_out="OUTPUT", socket_type="NodeSocketColor")
    a, b = g.nodes.new("NodeGroupInput"), g.nodes.new("NodeGroupOutput")
    a.location = (-840, 700)
    t = Tree(g)
    xy = t.node("TexCoord").outputs["Window"]

    def strand(x, y, d):
        field = t.vector(xy, (W / x, H / y, 1))
        return t.noise(field, 1, d, 0.68)

    # Rice-sized clumps, interwoven fibres and a broadband tooth. Fixed to the sheet.
    clumps = strand(22, 18, 4)
    laid = strand(13, 1.1, 3)
    fibres = strand(1.6, 2.9, 2)
    tooth = strand(0.87, 0.73, 1)
    coarse = t.mad(clumps, 0.90, t.mul(laid, 0.53))
    fine = t.mad(fibres, 0.69, t.mul(tooth, 1.06))
    field = t.plus(t.plus(coarse, fine), -1.59)
    pressure = t.mad(field, a.outputs[1], 1.0)
    result = t.vector(a.outputs[0], pressure)
    b.location = (result.node.location.x + 280, 260)
    t.connect(result, b.inputs[0])
    return g


sheet = paper_surface()


class Plate(Tree):
    def __init__(self, name, c):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.m.diffuse_color = color(c)
        self.m.cycles.emission_sampling = "NONE"
        super().__init__(self.m.node_tree)
        self.g.nodes.clear()
        xyz = self.node("TexCoord")
        self.uv = xyz.outputs["UV"]
        self.gen = xyz.outputs["Generated"]
        self.window = xyz.outputs["Window"]
        self.base = c

    def wash(self, stops, axis=1, scale=(1.0, 1.0, 1.0), freq=12, jitter=0.15, coord=None):
        v = self.gen if coord is None else coord
        n = self.noise(self.vector(v, scale), freq)
        p = self.axis(v, axis)
        return self.ramp(self.mad(self.plus(n, -0.5), jitter, p), stops)

    def finish(self, src=None, grain=0.63, opacity=None):
        if src is None:
            src = self.base
        src = color(src) if isinstance(src, (str, tuple)) else src
        if grain:
            src = self.node("Group", src, grain, node_tree=sheet, depth=1).outputs[0]
        # A transparent ray and premultiplied emission give a deterministic overprint
        # even on the thinnest membranes. No stochastic choice of a scattering lobe.
        dye = self.node("Emission", src, 1.0 if opacity is None else opacity).outputs[0]
        if opacity is not None:
            trans = self.calc("SUBTRACT", 1.0, opacity)
            clear = self.node("BsdfTransparent", trans).outputs[0]
            dye = self.node("AddShader", clear, dye).outputs[0]
        self.node("OutputMaterial", dye)
        return self.m


inks = {}


def ink(c, grain=0.61):
    key = c, grain
    if key not in inks:
        inks[key] = Plate("Ink • " + str(c), c).finish(grain=grain)
    return inks[key]


def pigment(name, c, blot, scale=8, amount=0.5, grain=0.67, vein=(1, 1, 1)):
    p = Plate(name, c)
    n = p.noise(p.vector(p.gen, vein), scale, 4, 0.64, 0.25)
    return p.finish(p.blend(p.mul(n, amount), c, blot), grain)


def wash(name, stops, axis=1, grain=0.6, jitter=0.16, scale=(1, 1, 1), freq=12):
    p = Plate(name, stops[0][1])
    return p.finish(p.wash(stops, axis, scale, freq, jitter), grain)
