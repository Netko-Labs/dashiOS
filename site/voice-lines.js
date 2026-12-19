// Scripted conversations. Word cues are in milliseconds from the start of each clip.
window.voiceLines = {
  en: {
    route: [
      {
        ask: "Find direct trains from Kyoto to Tokyo after five.",
        reply: "Two trains match. The later one is cheaper.",
        hear: [476, 771, 1161, 1607, 1814, 2461, 2599, 3197, 3534],
        think: 4525,
        say: [5637, 5843, 6241, 6896, 7020, 7278, 7417, 7586],
        end: 8425,
      },
      {
        ask: "Open the cheaper one. When does it arrive?",
        reply: "You’ll get to Tokyo at eight this evening.",
        hear: [9792, 10144, 10292, 10708, 11284, 11453, 11676, 11831],
        think: 12975,
        say: [14095, 14253, 14403, 14514, 15036, 15186, 15389, 15577],
        end: 16400,
      },
    ],
    signin: [
      {
        ask: "Sign me in with my saved password.",
        reply: "You can approve the login without sharing your password with me.",
        hear: [503, 764, 954, 1075, 1222, 1439, 1830],
        think: 3000,
        say: [4123, 4273, 4420, 4860, 4970, 5636, 6017, 6349, 6481, 6979, 7149],
        end: 7800,
      },
    ],
    passenger: [
      {
        ask: "Fill in my details. Window seat, please. Stop before payment.",
        reply: "Your seat is by the window. The form is ready for review.",
        hear: [482, 687, 781, 962, 2056, 2460, 2751, 3482, 3833, 4219],
        think: 5225,
        say: [6346, 6591, 6885, 7031, 7192, 7299, 8061, 8214, 8554, 8708, 8998, 9130],
        end: 10000,
      },
    ],
    chess: [
      {
        ask: "Play bishop to c4 against the computer.",
        reply: "Black plays knight to c6.",
        hear: [425, 703, 1107, 1241, 1894, 2236, 2338],
        think: 3500,
        say: [4603, 4933, 5235, 5463, 5574],
        end: 6575,
      },
      {
        ask: "Queen to h5.",
        reply: "Knight to f6. Your queen is under attack.",
        hear: [7919, 8248, 8409],
        think: 9675,
        say: [10832, 11113, 11281, 12120, 12289, 12576, 12669, 12891],
        end: 13775,
      },
    ],
    mate: [
      {
        ask: "Queen takes f7.",
        reply: "Checkmate! Your bishop protects the queen.",
        hear: [430, 749, 1118],
        think: 2300,
        say: [3429, 4036, 4179, 4514, 4921, 5023],
        end: 5875,
      },
    ],
    retreat: [
      {
        ask: "Move my queen to h4.",
        reply: "Black plays bishop to c5. Your move.",
        hear: [480, 735, 936, 1293, 1426],
        think: 2625,
        say: [3728, 4054, 4383, 4704, 4813, 5694, 5861],
        end: 6650,
      },
    ],
  },
  es: {
    route: [
      {
        ask: "Busca trenes directos de Kioto a Tokio después de las cinco.",
        reply: "Hay dos trenes. El segundo es más barato.",
        hear: [226, 607, 971, 1479, 1617, 2054, 2169, 2542, 2999, 3081, 3274],
        think: 3825,
        say: [4801, 4958, 5191, 5791, 5934, 6348, 6505, 6723],
        end: 7350,
      },
      {
        ask: "Abre el más barato. ¿A qué hora llega?",
        reply: "Llegarás a Tokio a las ocho de la noche.",
        hear: [8476, 8728, 8860, 9101, 9711, 9814, 9975, 10216],
        think: 10750,
        say: [11723, 12321, 12461, 12924, 12979, 13188, 13462, 13545, 13665],
        end: 14200,
      },
    ],
    signin: [
      {
        ask: "Inicia sesión con mi contraseña guardada.",
        reply: "Puedes autorizar el acceso sin compartir tu contraseña conmigo.",
        hear: [226, 670, 1322, 1482, 1626, 2303],
        think: 3000,
        say: [3972, 4308, 4990, 5117, 5689, 5866, 6497, 6619, 7252],
        end: 7875,
      },
    ],
    passenger: [
      {
        ask: "Rellena mis datos. Quiero ventanilla. Para antes de pagar.",
        reply: "Tienes un asiento de ventanilla. Ya puedes revisar el formulario.",
        hear: [230, 652, 844, 1427, 1689, 2523, 2733, 3068, 3164],
        think: 3675,
        say: [4649, 4996, 5139, 5595, 5674, 6682, 6876, 7208, 7667, 7790],
        end: 8575,
      },
    ],
    chess: [
      {
        ask: "Mueve el alfil a c4 contra la computadora.",
        reply: "Las negras juegan caballo a c6.",
        hear: [225, 499, 616, 1098, 1222, 1816, 2164, 2275],
        think: 3150,
        say: [4128, 4341, 4814, 5222, 5709, 5808],
        end: 6525,
      },
      {
        ask: "Dama a h5.",
        reply: "Caballo a f6. Tu dama está bajo ataque.",
        hear: [7663, 8060, 8144],
        think: 9125,
        say: [10099, 10580, 10632, 11403, 11550, 11798, 12062, 12287],
        end: 12875,
      },
    ],
    mate: [
      {
        ask: "Dama por f7.",
        reply: "¡Jaque mate! Tu alfil protege a la dama.",
        hear: [242, 604, 788],
        think: 1725,
        say: [2701, 3025, 3490, 3638, 4016, 4466, 4518, 4637],
        end: 5125,
      },
    ],
    retreat: [
      {
        ask: "Mueve mi dama a h4.",
        reply: "Las negras juegan alfil a c5. Te toca.",
        hear: [236, 569, 744, 1248, 1334],
        think: 2275,
        say: [3252, 3447, 3857, 4226, 4582, 4676, 5365, 5519],
        end: 6025,
      },
    ],
  },
};
