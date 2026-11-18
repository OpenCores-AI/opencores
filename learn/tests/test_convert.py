"""MLX adapter -> PEFT adapter conversion (the math of the two LoRA conventions) and the llama.cpp command."""
import json
import os
import struct
import tempfile
import unittest

from .helpers import rmtree
from learn import convert


def f32(values):
    return struct.pack(f"<{len(values)}f", *values)


def unf32(data):
    return list(struct.unpack(f"<{len(data) // 4}f", data))


class Convert(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()

    def tearDown(self):
        rmtree(self.dir)

    def mlx_adapter(self, r=2, d_in=3, d_out=4, scale=20.0):
        mdir = os.path.join(self.dir, "mlx")
        os.makedirs(mdir)
        a = [float(i) for i in range(d_in * r)]  # (in, r)
        b = [float(100 + i) for i in range(r * d_out)]  # (r, out)
        t = {"model.layers.0.self_attn.q_proj.lora_a": ("F32", [d_in, r], f32(a)),
             "model.layers.0.self_attn.q_proj.lora_b": ("F32", [r, d_out], f32(b)),
             "model.layers.1.mlp.down_proj.lora_a": ("F32", [d_in, r], f32(a)),
             "model.layers.1.mlp.down_proj.lora_b": ("F32", [r, d_out], f32(b))}
        convert.write_safetensors(os.path.join(mdir, "adapters.safetensors"), t)
        with open(os.path.join(mdir, "adapter_config.json"), "w") as f:
            json.dump({"fine_tune_type": "lora", "num_layers": 2, "lora_parameters": {"rank": r, "scale": scale, "dropout": 0.0}}, f)
        return mdir, a, b

    def test_roundtrip(self):
        p = os.path.join(self.dir, "x.safetensors")
        t = {"w": ("F32", [2, 2], f32([1, 2, 3, 4])), "h": ("F16", [3], b"\x00\x3c" * 3)}
        convert.write_safetensors(p, t, {"format": "pt"})
        back, meta = convert.read_safetensors(p)
        self.assertEqual(back, t)
        self.assertEqual(meta, {"format": "pt"})

    def test_transpose(self):
        data, shape = convert.transpose2d(f32([1, 2, 3, 4, 5, 6]), [2, 3], "F32")
        self.assertEqual(shape, [3, 2])
        self.assertEqual(unf32(data), [1, 4, 2, 5, 3, 6])

    def test_mlx_to_peft(self):
        r, d_in, d_out, scale = 2, 3, 4, 20.0
        mdir, a, b = self.mlx_adapter(r, d_in, d_out, scale)
        out = os.path.join(self.dir, "peft")
        cfg = convert.mlx_to_peft(mdir, out, base_model="local")
        self.assertEqual(cfg["r"], r)
        self.assertEqual(cfg["lora_alpha"], scale * r)  # PEFT scaling alpha/r == MLX scale
        self.assertEqual(cfg["target_modules"], ["down_proj", "q_proj"])
        t, _ = convert.read_safetensors(os.path.join(out, "adapter_model.safetensors"))
        A = t["base_model.model.model.layers.0.self_attn.q_proj.lora_A.weight"]
        B = t["base_model.model.model.layers.0.self_attn.q_proj.lora_B.weight"]
        self.assertEqual(A[1], [r, d_in])
        self.assertEqual(B[1], [d_out, r])
        # The adapter's contribution x -> scale * x a b (MLX) equals (alpha/r) * x A^T B^T (PEFT) for a test vector.
        x = [1.0, -2.0, 0.5]
        am = [a[i * r:(i + 1) * r] for i in range(d_in)]
        bm = [b[i * d_out:(i + 1) * d_out] for i in range(r)]
        xa = [sum(x[i] * am[i][k] for i in range(d_in)) for k in range(r)]
        mlx = [scale * sum(xa[k] * bm[k][j] for k in range(r)) for j in range(d_out)]
        Am, Bm = unf32(A[2]), unf32(B[2])
        Am = [Am[k * d_in:(k + 1) * d_in] for k in range(r)]
        Bm = [Bm[j * r:(j + 1) * r] for j in range(d_out)]
        xA = [sum(x[i] * Am[k][i] for i in range(d_in)) for k in range(r)]
        peft = [(cfg["lora_alpha"] / cfg["r"]) * sum(xA[k] * Bm[j][k] for k in range(r)) for j in range(d_out)]
        for u, v in zip(mlx, peft):
            self.assertAlmostEqual(u, v, places=3)

    def test_prefix_strip_and_errors(self):
        mdir, _, _ = self.mlx_adapter()
        out = os.path.join(self.dir, "peft2")
        convert.mlx_to_peft(mdir, out, strip_prefixes=("model.",))
        t, _ = convert.read_safetensors(os.path.join(out, "adapter_model.safetensors"))
        self.assertTrue(all(k.startswith("base_model.model.layers.") for k in t))
        with open(os.path.join(mdir, "adapter_config.json"), "w") as f:
            json.dump({"fine_tune_type": "dora"}, f)
        with self.assertRaises(convert.ConvertError):
            convert.mlx_to_peft(mdir, os.path.join(self.dir, "peft3"))

    def test_gguf_command_and_missing_tools(self):
        cmd = convert.gguf_command("/opt/llama.cpp", "python3", "/p", "/cfg", "/o.gguf")
        self.assertEqual(cmd, ["python3", "/opt/llama.cpp/convert_lora_to_gguf.py", "--base", "/cfg", "--outtype", "f16",
                               "--outfile", "/o.gguf", "/p"])
        with self.assertRaises(convert.ConvertError):
            convert.peft_to_gguf(None, "python3", "/p", "/cfg", os.path.join(self.dir, "o.gguf"))
        fake = os.path.join(self.dir, "llama.cpp")
        os.makedirs(fake)
        open(os.path.join(fake, "convert_lora_to_gguf.py"), "w").close()
        with self.assertRaises(convert.ConvertError):  # no base config
            convert.peft_to_gguf(fake, "python3", "/p", os.path.join(self.dir, "nocfg"), os.path.join(self.dir, "o.gguf"))


if __name__ == "__main__":
    unittest.main()
