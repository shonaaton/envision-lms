Maia-1 chess nets (maia-1100 ... maia-1900), used by the Maia bots in Play vs Computer.

Source weights: CSSLab, https://github.com/CSSLab/maia-chess (GPL-3.0-or-later)
ONNX export:    https://huggingface.co/cstr/maia-chess-onnx-opset15 (the lc0-exported
                maia-<elo>.onnx files, NOT the broken *-opset15.onnx ones)
Licence:        GPL-3.0-or-later - https://www.gnu.org/licenses/gpl-3.0.html

Input [1,112,8,8] lc0 classical planes, output policy [1,1858]: see src/lib/maia/maiaEncoding.ts.
