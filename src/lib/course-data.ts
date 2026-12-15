import { Course } from "@/types";

// Data compiled from public sources: BlueGolf, Golfify, GolfPass, etc.
// Creek tees confirmed on both courses.

export const FOREST_CREEK_NORTH: Course = {
  id: "forest-creek-north",
  name: "Forest Creek North",
  location: "Pinehurst, NC",
  par: 72,
  tees: [
    { id: "championship", name: "Championship", yards: 7185, rating: 74.8, slope: 145 },
    { id: "long", name: "Long", yards: 6713, rating: 72.6, slope: 141 },
    { id: "creek", name: "Creek", yards: 6466, rating: 71.4, slope: 139 },
    { id: "intermediate", name: "Intermediate", yards: 6261, rating: 70.5, slope: 135 },
    { id: "medium", name: "Medium", yards: 5862, rating: 68.9, slope: 128 },
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 13, yardsByTee: { championship: 378, long: 371, creek: 371, intermediate: 344, medium: 304 } },
    { number: 2, par: 3, strokeIndex: 15, yardsByTee: { championship: 205, long: 185, creek: 162, intermediate: 162, medium: 138 } },
    { number: 3, par: 5, strokeIndex: 3, yardsByTee: { championship: 544, long: 519, creek: 519, intermediate: 478, medium: 418 } },
    { number: 4, par: 3, strokeIndex: 17, yardsByTee: { championship: 162, long: 151, creek: 151, intermediate: 140, medium: 129 } },
    { number: 5, par: 4, strokeIndex: 7, yardsByTee: { championship: 430, long: 409, creek: 389, intermediate: 389, medium: 379 } },
    { number: 6, par: 4, strokeIndex: 11, yardsByTee: { championship: 385, long: 361, creek: 361, intermediate: 342, medium: 342 } },
    { number: 7, par: 4, strokeIndex: 9, yardsByTee: { championship: 447, long: 421, creek: 394, intermediate: 394, medium: 368 } },
    { number: 8, par: 4, strokeIndex: 1, yardsByTee: { championship: 479, long: 439, creek: 400, intermediate: 400, medium: 356 } },
    { number: 9, par: 5, strokeIndex: 5, yardsByTee: { championship: 552, long: 509, creek: 509, intermediate: 478, medium: 470 } },
    { number: 10, par: 5, strokeIndex: 2, yardsByTee: { championship: 557, long: 535, creek: 535, intermediate: 514, medium: 483 } },
    { number: 11, par: 4, strokeIndex: 12, yardsByTee: { championship: 440, long: 409, creek: 381, intermediate: 381, medium: 381 } },
    { number: 12, par: 4, strokeIndex: 4, yardsByTee: { championship: 415, long: 400, creek: 373, intermediate: 373, medium: 365 } },
    { number: 13, par: 4, strokeIndex: 14, yardsByTee: { championship: 390, long: 350, creek: 350, intermediate: 325, medium: 299 } },
    { number: 14, par: 3, strokeIndex: 16, yardsByTee: { championship: 212, long: 184, creek: 184, intermediate: 160, medium: 149 } },
    { number: 15, par: 4, strokeIndex: 10, yardsByTee: { championship: 430, long: 398, creek: 372, intermediate: 372, medium: 360 } },
    { number: 16, par: 3, strokeIndex: 18, yardsByTee: { championship: 208, long: 180, creek: 151, intermediate: 151, medium: 136 } },
    { number: 17, par: 4, strokeIndex: 6, yardsByTee: { championship: 437, long: 398, creek: 370, intermediate: 370, medium: 361 } },
    { number: 18, par: 5, strokeIndex: 8, yardsByTee: { championship: 514, long: 494, creek: 494, intermediate: 488, medium: 424 } },
  ],
};

export const FOREST_CREEK_SOUTH: Course = {
  id: "forest-creek-south",
  name: "Forest Creek South",
  location: "Pinehurst, NC",
  par: 72,
  tees: [
    { id: "championship", name: "Championship", yards: 7016, rating: 73.6, slope: 138 },
    { id: "long", name: "Long", yards: 6575, rating: 71.2, slope: 133 },
    { id: "creek", name: "Creek", yards: 6395, rating: 70.2, slope: 131 },
    { id: "intermediate", name: "Intermediate", yards: 6176, rating: 69.3, slope: 127 },
    { id: "medium", name: "Medium", yards: 5809, rating: 68.0, slope: 124 },
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 9, yardsByTee: { championship: 394, long: 370, creek: 370, intermediate: 356, medium: 351 } },
    { number: 2, par: 3, strokeIndex: 15, yardsByTee: { championship: 190, long: 169, creek: 169, intermediate: 150, medium: 144 } },
    { number: 3, par: 5, strokeIndex: 7, yardsByTee: { championship: 510, long: 477, creek: 477, intermediate: 471, medium: 462 } },
    { number: 4, par: 4, strokeIndex: 5, yardsByTee: { championship: 435, long: 411, creek: 383, intermediate: 383, medium: 349 } },
    { number: 5, par: 4, strokeIndex: 13, yardsByTee: { championship: 367, long: 344, creek: 344, intermediate: 323, medium: 306 } },
    { number: 6, par: 3, strokeIndex: 17, yardsByTee: { championship: 181, long: 170, creek: 170, intermediate: 141, medium: 136 } },
    { number: 7, par: 5, strokeIndex: 1, yardsByTee: { championship: 560, long: 532, creek: 532, intermediate: 484, medium: 477 } },
    { number: 8, par: 4, strokeIndex: 11, yardsByTee: { championship: 355, long: 337, creek: 337, intermediate: 332, medium: 293 } },
    { number: 9, par: 4, strokeIndex: 3, yardsByTee: { championship: 426, long: 387, creek: 342, intermediate: 342, medium: 310 } },
    { number: 10, par: 3, strokeIndex: 14, yardsByTee: { championship: 224, long: 199, creek: 177, intermediate: 177, medium: 166 } },
    { number: 11, par: 4, strokeIndex: 16, yardsByTee: { championship: 364, long: 340, creek: 340, intermediate: 333, medium: 310 } },
    { number: 12, par: 5, strokeIndex: 2, yardsByTee: { championship: 592, long: 555, creek: 525, intermediate: 525, medium: 518 } },
    { number: 13, par: 4, strokeIndex: 4, yardsByTee: { championship: 433, long: 407, creek: 371, intermediate: 371, medium: 361 } },
    { number: 14, par: 5, strokeIndex: 12, yardsByTee: { championship: 521, long: 505, creek: 505, intermediate: 477, medium: 473 } },
    { number: 15, par: 4, strokeIndex: 10, yardsByTee: { championship: 428, long: 399, creek: 390, intermediate: 390, medium: 325 } },
    { number: 16, par: 4, strokeIndex: 6, yardsByTee: { championship: 415, long: 396, creek: 386, intermediate: 386, medium: 327 } },
    { number: 17, par: 3, strokeIndex: 18, yardsByTee: { championship: 195, long: 172, creek: 172, intermediate: 166, medium: 138 } },
    { number: 18, par: 4, strokeIndex: 8, yardsByTee: { championship: 426, long: 405, creek: 405, intermediate: 369, medium: 363 } },
  ],
};

// ---------------------------------------------------------------------------
// Pinehurst Resort, Courses No. 1-9 (Pinehurst, NC)
// Hole pars, men's handicaps and per-hole yardages: pinehurst.com course pages
//   (https://www.pinehurst.com/golf/courses/no-N/), checked Dec 2026.
// Men's course rating / slope, in order of preference: official Pinehurst
//   scorecard PDFs (No. 5, 8, 9), GolfUSAInfo / Fairway Handicap men's ratings
//   (match the official cards where both exist), then the USGA NCRDB.
// Tees with no published men's rating are left out and marked TODO.
// ---------------------------------------------------------------------------

export const PINEHURST_NO_1: Course = {
  id: "pinehurst-no-1",
  name: "Pinehurst No. 1",
  location: "Pinehurst, NC",
  par: 70,
  tees: [
    { id: "blue", name: "Blue", yards: 6089, rating: 68.4, slope: 118 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "white", name: "White", yards: 5806, rating: 67.4, slope: 113 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "green", name: "Green", yards: 5466, rating: 65.5, slope: 109 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "red", name: "Red", yards: 5167, rating: 64.1, slope: 107 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "yellow", name: "Yellow", yards: 4197, rating: 61.0, slope: 95 }, // rating: GolfUSAInfo / Fairway Handicap
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 3, yardsByTee: { blue: 391, white: 365, green: 365, red: 319, yellow: 237 } },
    { number: 2, par: 4, strokeIndex: 1, yardsByTee: { blue: 401, white: 391, green: 358, red: 358, yellow: 358 } },
    { number: 3, par: 4, strokeIndex: 7, yardsByTee: { blue: 353, white: 345, green: 345, red: 331, yellow: 250 } },
    { number: 4, par: 5, strokeIndex: 17, yardsByTee: { blue: 466, white: 458, green: 422, red: 422, yellow: 340 } },
    { number: 5, par: 3, strokeIndex: 11, yardsByTee: { blue: 173, white: 143, green: 118, red: 118, yellow: 90 } },
    { number: 6, par: 4, strokeIndex: 5, yardsByTee: { blue: 375, white: 355, green: 355, red: 281, yellow: 215 } },
    { number: 7, par: 3, strokeIndex: 15, yardsByTee: { blue: 167, white: 161, green: 143, red: 143, yellow: 104 } },
    { number: 8, par: 4, strokeIndex: 13, yardsByTee: { blue: 366, white: 338, green: 338, red: 249, yellow: 249 } },
    { number: 9, par: 3, strokeIndex: 9, yardsByTee: { blue: 148, white: 126, green: 126, red: 109, yellow: 106 } },
    { number: 10, par: 4, strokeIndex: 14, yardsByTee: { blue: 367, white: 357, green: 327, red: 327, yellow: 242 } },
    { number: 11, par: 4, strokeIndex: 2, yardsByTee: { blue: 410, white: 394, green: 394, red: 385, yellow: 262 } },
    { number: 12, par: 3, strokeIndex: 10, yardsByTee: { blue: 222, white: 218, green: 157, red: 136, yellow: 136 } },
    { number: 13, par: 4, strokeIndex: 6, yardsByTee: { blue: 414, white: 369, green: 331, red: 369, yellow: 331 } },
    { number: 14, par: 4, strokeIndex: 12, yardsByTee: { blue: 337, white: 324, green: 324, red: 316, yellow: 227 } },
    { number: 15, par: 4, strokeIndex: 8, yardsByTee: { blue: 352, white: 345, green: 324, red: 324, yellow: 235 } },
    { number: 16, par: 4, strokeIndex: 4, yardsByTee: { blue: 390, white: 381, green: 303, red: 303, yellow: 227 } },
    { number: 17, par: 4, strokeIndex: 16, yardsByTee: { blue: 331, white: 318, green: 318, red: 288, yellow: 288 } },
    { number: 18, par: 5, strokeIndex: 18, yardsByTee: { blue: 426, white: 418, green: 418, red: 389, yellow: 300 } },
  ],
};

export const PINEHURST_NO_2: Course = {
  id: "pinehurst-no-2",
  name: "Pinehurst No. 2",
  location: "Pinehurst, NC",
  par: 72,
  // Resort par 72. The U.S. Open setup plays holes 8 and 16 as par 4s (par 70);
  // its rating below is the par-70 rating. TODO: the app has one par per hole,
  // so U.S. Open tee scoring and course handicap use the par-72 layout.
  tees: [
    { id: "us-open", name: "US Open", yards: 7588, rating: 76.5, slope: 138 }, // rated as par 70 (U.S. Open setup plays holes 8 and 16 as par 4s) // rating: GolfUSAInfo / Fairway Handicap
    { id: "blue", name: "Blue", yards: 6961, rating: 73.7, slope: 133 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "ross", name: "Ross", yards: 6627, rating: 71.9, slope: 130 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "white", name: "White", yards: 6307, rating: 70.7, slope: 126 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "tufts", name: "Tufts", yards: 5949, rating: 68.9, slope: 124 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "green", name: "Green", yards: 5771, rating: 68.0, slope: 123 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "red", name: "Red", yards: 5302, rating: 65.5, slope: 117 }, // rating: GolfUSAInfo / Fairway Handicap
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 11, yardsByTee: { "us-open": 402, blue: 393, ross: 393, white: 376, tufts: 376, green: 366, red: 340 } },
    { number: 2, par: 4, strokeIndex: 3, yardsByTee: { "us-open": 507, blue: 439, ross: 411, white: 411, tufts: 411, green: 390, red: 342 } },
    { number: 3, par: 4, strokeIndex: 9, yardsByTee: { "us-open": 387, blue: 350, ross: 350, white: 330, tufts: 330, green: 309, red: 283 } },
    { number: 4, par: 4, strokeIndex: 1, yardsByTee: { "us-open": 529, blue: 474, ross: 434, white: 434, tufts: 326, green: 326, red: 316 } },
    { number: 5, par: 5, strokeIndex: 15, yardsByTee: { "us-open": 576, blue: 508, ross: 508, white: 462, tufts: 432, green: 432, red: 417 } },
    { number: 6, par: 3, strokeIndex: 5, yardsByTee: { "us-open": 242, blue: 203, ross: 178, white: 178, tufts: 170, green: 170, red: 116 } },
    { number: 7, par: 4, strokeIndex: 7, yardsByTee: { "us-open": 424, blue: 393, ross: 393, white: 385, tufts: 313, green: 313, red: 306 } },
    { number: 8, par: 5, strokeIndex: 17, yardsByTee: { "us-open": 502, blue: 469, ross: 469, white: 440, tufts: 440, green: 419, red: 400 } },
    { number: 9, par: 3, strokeIndex: 13, yardsByTee: { "us-open": 191, blue: 174, ross: 148, white: 148, tufts: 148, green: 140, red: 124 } },
    { number: 10, par: 5, strokeIndex: 18, yardsByTee: { "us-open": 617, blue: 580, ross: 580, white: 455, tufts: 455, green: 438, red: 421 } },
    { number: 11, par: 4, strokeIndex: 8, yardsByTee: { "us-open": 483, blue: 455, ross: 375, white: 375, tufts: 375, green: 358, red: 320 } },
    { number: 12, par: 4, strokeIndex: 10, yardsByTee: { "us-open": 484, blue: 419, ross: 360, white: 360, tufts: 360, green: 336, red: 293 } },
    { number: 13, par: 4, strokeIndex: 6, yardsByTee: { "us-open": 385, blue: 375, ross: 375, white: 358, tufts: 358, green: 327, red: 278 } },
    { number: 14, par: 4, strokeIndex: 2, yardsByTee: { "us-open": 473, blue: 433, ross: 419, white: 419, tufts: 347, green: 347, red: 337 } },
    { number: 15, par: 3, strokeIndex: 12, yardsByTee: { "us-open": 202, blue: 183, ross: 170, white: 170, tufts: 153, green: 153, red: 124 } },
    { number: 16, par: 5, strokeIndex: 16, yardsByTee: { "us-open": 528, blue: 513, ross: 513, white: 478, tufts: 437, green: 437, red: 411 } },
    { number: 17, par: 3, strokeIndex: 14, yardsByTee: { "us-open": 205, blue: 185, ross: 185, white: 162, tufts: 152, green: 152, red: 145 } },
    { number: 18, par: 4, strokeIndex: 4, yardsByTee: { "us-open": 451, blue: 415, ross: 366, white: 366, tufts: 366, green: 358, red: 329 } },
  ],
};

export const PINEHURST_NO_3: Course = {
  id: "pinehurst-no-3",
  name: "Pinehurst No. 3",
  location: "Pinehurst, NC",
  par: 68,
  tees: [
    { id: "white", name: "White", yards: 5155, rating: 64.9, slope: 112 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "green", name: "Green", yards: 4823, rating: 63.7, slope: 105 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "red", name: "Red", yards: 4347, rating: 62.0, slope: 100 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "yellow", name: "Yellow", yards: 3642, rating: 59.9, slope: 93 }, // rating: GolfUSAInfo / Fairway Handicap
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 11, yardsByTee: { white: 283, green: 263, red: 251, yellow: 193 } },
    { number: 2, par: 3, strokeIndex: 15, yardsByTee: { white: 119, green: 109, red: 98, yellow: 60 } },
    { number: 3, par: 4, strokeIndex: 1, yardsByTee: { white: 346, green: 316, red: 307, yellow: 267 } },
    { number: 4, par: 3, strokeIndex: 7, yardsByTee: { white: 151, green: 124, red: 113, yellow: 82 } },
    { number: 5, par: 4, strokeIndex: 13, yardsByTee: { white: 296, green: 285, red: 276, yellow: 187 } },
    { number: 6, par: 3, strokeIndex: 9, yardsByTee: { white: 166, green: 149, red: 134, yellow: 97 } },
    { number: 7, par: 4, strokeIndex: 5, yardsByTee: { white: 327, green: 304, red: 278, yellow: 252 } },
    { number: 8, par: 3, strokeIndex: 17, yardsByTee: { white: 111, green: 99, red: 83, yellow: 76 } },
    { number: 9, par: 4, strokeIndex: 3, yardsByTee: { white: 327, green: 311, red: 283, yellow: 244 } },
    { number: 10, par: 4, strokeIndex: 2, yardsByTee: { white: 338, green: 321, red: 309, yellow: 238 } },
    { number: 11, par: 5, strokeIndex: 16, yardsByTee: { white: 502, green: 458, red: 429, yellow: 389 } },
    { number: 12, par: 3, strokeIndex: 6, yardsByTee: { white: 196, green: 177, red: 124, yellow: 119 } },
    { number: 13, par: 5, strokeIndex: 18, yardsByTee: { white: 423, green: 411, red: 403, yellow: 329 } },
    { number: 14, par: 3, strokeIndex: 12, yardsByTee: { white: 191, green: 177, red: 128, yellow: 109 } },
    { number: 15, par: 4, strokeIndex: 14, yardsByTee: { white: 328, green: 316, red: 296, yellow: 256 } },
    { number: 16, par: 4, strokeIndex: 10, yardsByTee: { white: 319, green: 297, red: 267, yellow: 241 } },
    { number: 17, par: 4, strokeIndex: 8, yardsByTee: { white: 346, green: 336, red: 306, yellow: 251 } },
    { number: 18, par: 4, strokeIndex: 4, yardsByTee: { white: 386, green: 370, red: 262, yellow: 252 } },
  ],
};

export const PINEHURST_NO_4: Course = {
  id: "pinehurst-no-4",
  name: "Pinehurst No. 4",
  location: "Pinehurst, NC",
  par: 72,
  tees: [
    { id: "orange", name: "Orange", yards: 7227, rating: 74.9, slope: 138 }, // rating: GolfUSAInfo / Fairway Handicap (matches NCRDB Gold)
    { id: "blue", name: "Blue", yards: 6961, rating: 73.7, slope: 135 }, // rating: GolfUSAInfo / Fairway Handicap (matches NCRDB)
    { id: "putter-boy", name: "Putter Boy", yards: 6658, rating: 72.0, slope: 133 }, // rating: USGA NCRDB Blue/White Hybrid (6658 yds)
    { id: "white", name: "White", yards: 6428, rating: 70.8, slope: 131 }, // rating: GolfUSAInfo / Fairway Handicap (matches NCRDB)
    { id: "lad", name: "Lad", yards: 6099, rating: 69.5, slope: 126 }, // NCRDB rated length 6129 vs card 6099 // rating: USGA NCRDB White/Green Hybrid
    { id: "green", name: "Green", yards: 5864, rating: 68.5, slope: 123 }, // rating: GolfUSAInfo / Fairway Handicap (matches NCRDB)
    { id: "red", name: "Red", yards: 5260, rating: 65.4, slope: 116 }, // rating: GolfUSAInfo / Fairway Handicap (matches NCRDB)
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 7, yardsByTee: { orange: 450, blue: 420, "putter-boy": 404, white: 404, lad: 382, green: 382, red: 319 } },
    { number: 2, par: 5, strokeIndex: 13, yardsByTee: { orange: 512, blue: 498, "putter-boy": 498, white: 473, lad: 473, green: 443, red: 402 } },
    { number: 3, par: 4, strokeIndex: 11, yardsByTee: { orange: 431, blue: 411, "putter-boy": 378, white: 378, lad: 378, green: 359, red: 276 } },
    { number: 4, par: 3, strokeIndex: 17, yardsByTee: { orange: 153, blue: 140, "putter-boy": 140, white: 119, lad: 119, green: 100, red: 83 } },
    { number: 5, par: 4, strokeIndex: 1, yardsByTee: { orange: 489, blue: 481, "putter-boy": 460, white: 460, lad: 355, green: 355, red: 341 } },
    { number: 6, par: 3, strokeIndex: 9, yardsByTee: { orange: 217, blue: 200, "putter-boy": 184, white: 184, lad: 159, green: 159, red: 132 } },
    { number: 7, par: 4, strokeIndex: 3, yardsByTee: { orange: 439, blue: 421, "putter-boy": 421, white: 404, lad: 380, green: 380, red: 356 } },
    { number: 8, par: 4, strokeIndex: 15, yardsByTee: { orange: 409, blue: 402, "putter-boy": 402, white: 374, lad: 374, green: 350, red: 331 } },
    { number: 9, par: 5, strokeIndex: 5, yardsByTee: { orange: 527, blue: 517, "putter-boy": 517, white: 484, lad: 464, green: 464, red: 436 } },
    { number: 10, par: 4, strokeIndex: 4, yardsByTee: { orange: 432, blue: 420, "putter-boy": 392, white: 392, lad: 362, green: 362, red: 345 } },
    { number: 11, par: 3, strokeIndex: 18, yardsByTee: { orange: 174, blue: 165, "putter-boy": 165, white: 137, lad: 137, green: 124, red: 102 } },
    { number: 12, par: 4, strokeIndex: 10, yardsByTee: { orange: 453, blue: 440, "putter-boy": 387, white: 387, lad: 360, green: 360, red: 340 } },
    { number: 13, par: 5, strokeIndex: 8, yardsByTee: { orange: 529, blue: 521, "putter-boy": 521, white: 504, lad: 504, green: 474, red: 455 } },
    { number: 14, par: 3, strokeIndex: 12, yardsByTee: { orange: 216, blue: 207, "putter-boy": 179, white: 179, lad: 161, green: 161, red: 115 } },
    { number: 15, par: 4, strokeIndex: 16, yardsByTee: { orange: 398, blue: 386, "putter-boy": 331, white: 331, lad: 331, green: 245, red: 228 } },
    { number: 16, par: 4, strokeIndex: 14, yardsByTee: { orange: 321, blue: 298, "putter-boy": 298, white: 274, lad: 274, green: 260, red: 244 } },
    { number: 17, par: 5, strokeIndex: 6, yardsByTee: { orange: 590, blue: 573, "putter-boy": 573, white: 536, lad: 510, green: 510, red: 426 } },
    { number: 18, par: 4, strokeIndex: 2, yardsByTee: { orange: 487, blue: 461, "putter-boy": 408, white: 408, lad: 376, green: 376, red: 329 } },
  ],
};

export const PINEHURST_NO_5: Course = {
  id: "pinehurst-no-5",
  name: "Pinehurst No. 5",
  location: "Pinehurst, NC",
  par: 72,
  tees: [
    { id: "gold", name: "Gold", yards: 6823, rating: 73.1, slope: 135 },
    { id: "blue", name: "Blue", yards: 6617, rating: 72.0, slope: 132 },
    { id: "white", name: "White", yards: 6174, rating: 69.8, slope: 126 },
    { id: "green", name: "Green", yards: 5685, rating: 67.4, slope: 119 },
    { id: "red", name: "Red", yards: 5223, rating: 64.9, slope: 112 },
    { id: "yellow", name: "Yellow", yards: 4357, rating: 61.9, slope: 105 },
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 7, yardsByTee: { gold: 410, blue: 403, white: 375, green: 337, red: 310, yellow: 235 } },
    { number: 2, par: 5, strokeIndex: 3, yardsByTee: { gold: 485, blue: 480, white: 450, green: 443, red: 414, yellow: 357 } },
    { number: 3, par: 4, strokeIndex: 15, yardsByTee: { gold: 393, blue: 352, white: 327, green: 315, red: 289, yellow: 289 } },
    { number: 4, par: 4, strokeIndex: 1, yardsByTee: { gold: 425, blue: 420, white: 392, green: 351, red: 323, yellow: 261 } },
    { number: 5, par: 3, strokeIndex: 17, yardsByTee: { gold: 166, blue: 168, white: 160, green: 141, red: 128, yellow: 120 } },
    { number: 6, par: 4, strokeIndex: 11, yardsByTee: { gold: 409, blue: 403, white: 391, green: 368, red: 319, yellow: 234 } },
    { number: 7, par: 4, strokeIndex: 13, yardsByTee: { gold: 377, blue: 353, white: 327, green: 317, red: 288, yellow: 288 } },
    { number: 8, par: 4, strokeIndex: 5, yardsByTee: { gold: 430, blue: 425, white: 389, green: 338, red: 290, yellow: 220 } },
    { number: 9, par: 4, strokeIndex: 9, yardsByTee: { gold: 380, blue: 372, white: 363, green: 353, red: 315, yellow: 285 } },
    { number: 10, par: 4, strokeIndex: 6, yardsByTee: { gold: 371, blue: 363, white: 334, green: 300, red: 292, yellow: 210 } },
    { number: 11, par: 4, strokeIndex: 16, yardsByTee: { gold: 385, blue: 381, white: 324, green: 311, red: 287, yellow: 237 } },
    { number: 12, par: 3, strokeIndex: 18, yardsByTee: { gold: 185, blue: 180, white: 158, green: 138, red: 110, yellow: 92 } },
    { number: 13, par: 5, strokeIndex: 2, yardsByTee: { gold: 523, blue: 511, white: 479, green: 439, red: 415, yellow: 340 } },
    { number: 14, par: 3, strokeIndex: 10, yardsByTee: { gold: 188, blue: 180, white: 161, green: 121, red: 106, yellow: 87 } },
    { number: 15, par: 4, strokeIndex: 8, yardsByTee: { gold: 436, blue: 397, white: 370, green: 350, red: 322, yellow: 274 } },
    { number: 16, par: 5, strokeIndex: 4, yardsByTee: { gold: 505, blue: 497, white: 471, green: 420, red: 407, yellow: 347 } },
    { number: 17, par: 4, strokeIndex: 12, yardsByTee: { gold: 388, blue: 370, white: 360, green: 329, red: 303, yellow: 241 } },
    { number: 18, par: 4, strokeIndex: 14, yardsByTee: { gold: 367, blue: 362, white: 343, green: 314, red: 305, yellow: 240 } },
  ],
};

export const PINEHURST_NO_6: Course = {
  id: "pinehurst-no-6",
  name: "Pinehurst No. 6",
  location: "Pinehurst, NC",
  par: 72,
  tees: [
    { id: "gold", name: "Gold", yards: 7053, rating: 74.7, slope: 139 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "blue", name: "Blue", yards: 6609, rating: 72.6, slope: 134 }, // rated length 6634 vs card 6609 // rating: GolfUSAInfo / Fairway Handicap
    { id: "white", name: "White", yards: 6180, rating: 69.8, slope: 127 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "fazio", name: "Fazio", yards: 5907, rating: 69.5, slope: 122 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "green", name: "Green", yards: 5683, rating: 67.6, slope: 120 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "cardinal", name: "Cardinal", yards: 5355, rating: 67.0, slope: 122 }, // NCRDB rated length 5378 vs card 5355 // rating: USGA NCRDB Green/Red Hybrid
    { id: "red", name: "Red", yards: 4992, rating: 64.3, slope: 112 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "yellow", name: "Yellow", yards: 4200, rating: 62.2, slope: 105 }, // rating: GolfUSAInfo / Fairway Handicap
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 3, yardsByTee: { gold: 441, blue: 411, white: 381, fazio: 355, green: 355, cardinal: 322, red: 322, yellow: 234 } },
    { number: 2, par: 5, strokeIndex: 13, yardsByTee: { gold: 537, blue: 529, white: 515, fazio: 461, green: 461, cardinal: 461, red: 422, yellow: 330 } },
    { number: 3, par: 3, strokeIndex: 15, yardsByTee: { gold: 198, blue: 176, white: 163, fazio: 136, green: 136, cardinal: 136, red: 112, yellow: 112 } },
    { number: 4, par: 4, strokeIndex: 7, yardsByTee: { gold: 402, blue: 379, white: 342, fazio: 310, green: 310, cardinal: 310, red: 239, yellow: 239 } },
    { number: 5, par: 4, strokeIndex: 1, yardsByTee: { gold: 415, blue: 391, white: 366, fazio: 366, green: 339, cardinal: 324, red: 324, yellow: 240 } },
    { number: 6, par: 5, strokeIndex: 17, yardsByTee: { gold: 515, blue: 492, white: 467, fazio: 467, green: 452, cardinal: 452, red: 397, yellow: 338 } },
    { number: 7, par: 3, strokeIndex: 11, yardsByTee: { gold: 213, blue: 171, white: 159, fazio: 159, green: 151, cardinal: 131, red: 131, yellow: 131 } },
    { number: 8, par: 4, strokeIndex: 9, yardsByTee: { gold: 385, blue: 371, white: 344, fazio: 344, green: 324, cardinal: 294, red: 294, yellow: 275 } },
    { number: 9, par: 4, strokeIndex: 5, yardsByTee: { gold: 441, blue: 420, white: 401, fazio: 381, green: 381, cardinal: 335, red: 335, yellow: 250 } },
    { number: 10, par: 5, strokeIndex: 18, yardsByTee: { gold: 500, blue: 475, white: 442, fazio: 442, green: 403, cardinal: 403, red: 377, yellow: 314 } },
    { number: 11, par: 4, strokeIndex: 8, yardsByTee: { gold: 417, blue: 398, white: 376, fazio: 355, green: 355, cardinal: 355, red: 278, yellow: 278 } },
    { number: 12, par: 4, strokeIndex: 2, yardsByTee: { gold: 413, blue: 359, white: 344, fazio: 344, green: 322, cardinal: 269, red: 269, yellow: 200 } },
    { number: 13, par: 3, strokeIndex: 12, yardsByTee: { gold: 212, blue: 186, white: 172, fazio: 146, green: 146, cardinal: 146, red: 132, yellow: 100 } },
    { number: 14, par: 4, strokeIndex: 6, yardsByTee: { gold: 391, blue: 368, white: 340, fazio: 340, green: 313, cardinal: 272, red: 272, yellow: 272 } },
    { number: 15, par: 5, strokeIndex: 16, yardsByTee: { gold: 499, blue: 490, white: 465, fazio: 465, green: 413, cardinal: 413, red: 399, yellow: 340 } },
    { number: 16, par: 3, strokeIndex: 14, yardsByTee: { gold: 223, blue: 181, white: 149, fazio: 149, green: 135, cardinal: 135, red: 92, yellow: 92 } },
    { number: 17, par: 4, strokeIndex: 10, yardsByTee: { gold: 415, blue: 387, white: 357, fazio: 332, green: 332, cardinal: 306, red: 306, yellow: 235 } },
    { number: 18, par: 4, strokeIndex: 4, yardsByTee: { gold: 436, blue: 425, white: 397, fazio: 355, green: 355, cardinal: 291, red: 291, yellow: 220 } },
  ],
};

export const PINEHURST_NO_7: Course = {
  id: "pinehurst-no-7",
  name: "Pinehurst No. 7",
  location: "Pinehurst, NC",
  par: 72,
  // TODO: Fairlady tee (4453 yds) left out, no published men's course rating / slope found.
  tees: [
    { id: "gold", name: "Gold", yards: 7216, rating: 75.5, slope: 143 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "blue", name: "Blue", yards: 6824, rating: 73.5, slope: 138 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "jones", name: "Jones", yards: 6585, rating: 72.7, slope: 136 }, // NCRDB rated length 6546 vs card 6585 // rating: USGA NCRDB
    { id: "white", name: "White", yards: 6347, rating: 71.6, slope: 130 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "fairwoods", name: "Fairwoods", yards: 6103, rating: 70.5, slope: 126 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "green", name: "Green", yards: 5709, rating: 68.7, slope: 121 }, // rating: GolfUSAInfo / Fairway Handicap
    { id: "green-red", name: "Green/Red", yards: 5373, rating: 67.0, slope: 122 }, // NCRDB rated length 5341 vs card 5373 // rating: USGA NCRDB Green/Red Hybrid
    { id: "red", name: "Red", yards: 5183, rating: 66.1, slope: 120 }, // NCRDB rated length 5133 vs card 5183; scorecard sites list an ambiguous 'Red Fairlady' men's 66.9/115 // rating: USGA NCRDB
    { id: "yellow", name: "Yellow", yards: 3833, rating: 60.6, slope: 101 }, // rating: GolfUSAInfo / Fairway Handicap
  ],
  holes: [
    { number: 1, par: 5, strokeIndex: 5, yardsByTee: { gold: 520, blue: 493, jones: 493, white: 476, fairwoods: 476, green: 460, "green-red": 420, red: 420, yellow: 318 } },
    { number: 2, par: 4, strokeIndex: 1, yardsByTee: { gold: 462, blue: 440, jones: 411, white: 411, fairwoods: 391, green: 391, "green-red": 323, red: 323, yellow: 213 } },
    { number: 3, par: 4, strokeIndex: 13, yardsByTee: { gold: 406, blue: 387, jones: 387, white: 367, fairwoods: 367, green: 295, "green-red": 295, red: 285, yellow: 184 } },
    { number: 4, par: 4, strokeIndex: 11, yardsByTee: { gold: 418, blue: 405, jones: 405, white: 386, fairwoods: 340, green: 340, "green-red": 340, red: 322, yellow: 217 } },
    { number: 5, par: 3, strokeIndex: 17, yardsByTee: { gold: 205, blue: 179, jones: 145, white: 145, fairwoods: 145, green: 111, "green-red": 111, red: 103, yellow: 103 } },
    { number: 6, par: 4, strokeIndex: 3, yardsByTee: { gold: 479, blue: 463, jones: 438, white: 438, fairwoods: 411, green: 411, "green-red": 353, red: 353, yellow: 228 } },
    { number: 7, par: 4, strokeIndex: 9, yardsByTee: { gold: 394, blue: 365, jones: 365, white: 329, fairwoods: 329, green: 291, "green-red": 261, red: 261, yellow: 215 } },
    { number: 8, par: 5, strokeIndex: 7, yardsByTee: { gold: 543, blue: 517, jones: 517, white: 495, fairwoods: 495, green: 445, "green-red": 445, red: 402, yellow: 305 } },
    { number: 9, par: 3, strokeIndex: 15, yardsByTee: { gold: 191, blue: 174, jones: 153, white: 153, fairwoods: 153, green: 124, "green-red": 113, red: 113, yellow: 113 } },
    { number: 10, par: 4, strokeIndex: 6, yardsByTee: { gold: 399, blue: 370, jones: 370, white: 337, fairwoods: 316, green: 316, "green-red": 294, red: 294, yellow: 188 } },
    { number: 11, par: 4, strokeIndex: 10, yardsByTee: { gold: 421, blue: 395, jones: 380, white: 380, fairwoods: 380, green: 323, "green-red": 323, red: 286, yellow: 229 } },
    { number: 12, par: 5, strokeIndex: 4, yardsByTee: { gold: 525, blue: 503, jones: 503, white: 464, fairwoods: 464, green: 431, "green-red": 431, red: 405, yellow: 305 } },
    { number: 13, par: 3, strokeIndex: 16, yardsByTee: { gold: 207, blue: 189, jones: 165, white: 165, fairwoods: 98, green: 98, "green-red": 98, red: 91, yellow: 91 } },
    { number: 14, par: 4, strokeIndex: 8, yardsByTee: { gold: 408, blue: 388, jones: 388, white: 364, fairwoods: 364, green: 337, "green-red": 314, red: 314, yellow: 203 } },
    { number: 15, par: 4, strokeIndex: 14, yardsByTee: { gold: 435, blue: 413, jones: 387, white: 387, fairwoods: 366, green: 366, "green-red": 326, red: 326, yellow: 233 } },
    { number: 16, par: 3, strokeIndex: 18, yardsByTee: { gold: 197, blue: 177, jones: 177, white: 149, fairwoods: 128, green: 128, "green-red": 128, red: 117, yellow: 117 } },
    { number: 17, par: 4, strokeIndex: 2, yardsByTee: { gold: 406, blue: 392, jones: 373, white: 373, fairwoods: 352, green: 352, "green-red": 308, red: 308, yellow: 217 } },
    { number: 18, par: 5, strokeIndex: 12, yardsByTee: { gold: 600, blue: 574, jones: 528, white: 528, fairwoods: 528, green: 490, "green-red": 490, red: 460, yellow: 354 } },
  ],
};

export const PINEHURST_NO_8: Course = {
  id: "pinehurst-no-8",
  name: "Pinehurst No. 8",
  location: "Pinehurst, NC",
  par: 72,
  tees: [
    { id: "gold", name: "Gold", yards: 7099, rating: 74.1, slope: 137 },
    { id: "blue", name: "Blue", yards: 6694, rating: 72.3, slope: 131 },
    { id: "white", name: "White", yards: 6311, rating: 70.3, slope: 128 },
    { id: "centennial", name: "Centennial", yards: 6012, rating: 68.8, slope: 124 },
    { id: "green", name: "Green", yards: 5805, rating: 68.0, slope: 121 },
    { id: "red", name: "Red", yards: 5153, rating: 64.5, slope: 113 }, // official card lists only a women's rating for Red; NCRDB men's rated length 5064 vs card 5153 // rating: USGA NCRDB
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 15, yardsByTee: { gold: 361, blue: 334, white: 316, centennial: 316, green: 302, red: 281 } },
    { number: 2, par: 5, strokeIndex: 9, yardsByTee: { gold: 559, blue: 532, white: 502, centennial: 502, green: 492, red: 418 } },
    { number: 3, par: 4, strokeIndex: 11, yardsByTee: { gold: 382, blue: 374, white: 358, centennial: 339, green: 339, red: 301 } },
    { number: 4, par: 4, strokeIndex: 5, yardsByTee: { gold: 464, blue: 437, white: 408, centennial: 406, green: 379, red: 338 } },
    { number: 5, par: 3, strokeIndex: 17, yardsByTee: { gold: 149, blue: 138, white: 115, centennial: 116, green: 98, red: 94 } },
    { number: 6, par: 5, strokeIndex: 1, yardsByTee: { gold: 605, blue: 585, white: 565, centennial: 453, green: 453, red: 450 } },
    { number: 7, par: 4, strokeIndex: 13, yardsByTee: { gold: 370, blue: 346, white: 323, centennial: 323, green: 313, red: 271 } },
    { number: 8, par: 3, strokeIndex: 7, yardsByTee: { gold: 236, blue: 204, white: 181, centennial: 155, green: 155, red: 81 } },
    { number: 9, par: 4, strokeIndex: 3, yardsByTee: { gold: 442, blue: 416, white: 392, centennial: 328, green: 328, red: 323 } },
    { number: 10, par: 4, strokeIndex: 6, yardsByTee: { gold: 441, blue: 416, white: 387, centennial: 387, green: 358, red: 339 } },
    { number: 11, par: 5, strokeIndex: 4, yardsByTee: { gold: 579, blue: 573, white: 550, centennial: 513, green: 513, red: 429 } },
    { number: 12, par: 4, strokeIndex: 18, yardsByTee: { gold: 373, blue: 353, white: 335, centennial: 320, green: 297, red: 289 } },
    { number: 13, par: 3, strokeIndex: 12, yardsByTee: { gold: 204, blue: 181, white: 165, centennial: 165, green: 132, red: 126 } },
    { number: 14, par: 4, strokeIndex: 8, yardsByTee: { gold: 404, blue: 363, white: 363, centennial: 352, green: 352, red: 307 } },
    { number: 15, par: 3, strokeIndex: 16, yardsByTee: { gold: 187, blue: 165, white: 145, centennial: 145, green: 131, red: 125 } },
    { number: 16, par: 4, strokeIndex: 10, yardsByTee: { gold: 398, blue: 368, white: 325, centennial: 332, green: 311, red: 286 } },
    { number: 17, par: 5, strokeIndex: 14, yardsByTee: { gold: 500, blue: 489, white: 464, centennial: 464, green: 456, red: 399 } },
    { number: 18, par: 4, strokeIndex: 2, yardsByTee: { gold: 445, blue: 420, white: 417, centennial: 396, green: 396, red: 296 } },
  ],
};

export const PINEHURST_NO_9: Course = {
  id: "pinehurst-no-9",
  name: "Pinehurst No. 9",
  location: "Pinehurst, NC",
  par: 72,
  // TODO: Red tee (4879 yds) left out, no published men's course rating / slope found.
  // TODO: Golden Bear tee (4302 yds) left out, no published men's course rating / slope found.
  tees: [
    { id: "gold", name: "Gold", yards: 7106, rating: 74.2, slope: 135 },
    { id: "blue", name: "Blue", yards: 6607, rating: 71.6, slope: 134 },
    { id: "white", name: "White", yards: 6147, rating: 69.6, slope: 125 },
    { id: "national", name: "National", yards: 5831, rating: 68.2, slope: 119 },
    { id: "green", name: "Green", yards: 5538, rating: 67.2, slope: 110 },
    { id: "yellow", name: "Yellow", yards: 3767, rating: 59.5, slope: 97 },
  ],
  holes: [
    { number: 1, par: 4, strokeIndex: 5, yardsByTee: { gold: 411, blue: 394, white: 375, national: 296, green: 296, yellow: 231 } },
    { number: 2, par: 3, strokeIndex: 13, yardsByTee: { gold: 190, blue: 180, white: 168, national: 168, green: 161, yellow: 102 } },
    { number: 3, par: 4, strokeIndex: 7, yardsByTee: { gold: 404, blue: 364, white: 327, national: 327, green: 304, yellow: 221 } },
    { number: 4, par: 5, strokeIndex: 1, yardsByTee: { gold: 572, blue: 548, white: 527, national: 498, green: 498, yellow: 274 } },
    { number: 5, par: 4, strokeIndex: 3, yardsByTee: { gold: 431, blue: 389, white: 375, national: 342, green: 342, yellow: 202 } },
    { number: 6, par: 4, strokeIndex: 11, yardsByTee: { gold: 421, blue: 389, white: 361, national: 361, green: 316, yellow: 219 } },
    { number: 7, par: 4, strokeIndex: 9, yardsByTee: { gold: 419, blue: 373, white: 355, national: 355, green: 320, yellow: 218 } },
    { number: 8, par: 5, strokeIndex: 15, yardsByTee: { gold: 536, blue: 503, white: 488, national: 488, green: 453, yellow: 306 } },
    { number: 9, par: 3, strokeIndex: 17, yardsByTee: { gold: 176, blue: 160, white: 142, national: 122, green: 122, yellow: 91 } },
    { number: 10, par: 5, strokeIndex: 10, yardsByTee: { gold: 515, blue: 490, white: 457, national: 423, green: 423, yellow: 276 } },
    { number: 11, par: 4, strokeIndex: 14, yardsByTee: { gold: 423, blue: 390, white: 337, national: 337, green: 314, yellow: 237 } },
    { number: 12, par: 3, strokeIndex: 18, yardsByTee: { gold: 175, blue: 160, white: 151, national: 151, green: 132, yellow: 101 } },
    { number: 13, par: 4, strokeIndex: 6, yardsByTee: { gold: 437, blue: 396, white: 349, national: 349, green: 326, yellow: 215 } },
    { number: 14, par: 4, strokeIndex: 2, yardsByTee: { gold: 417, blue: 402, white: 375, national: 329, green: 329, yellow: 214 } },
    { number: 15, par: 5, strokeIndex: 12, yardsByTee: { gold: 530, blue: 503, white: 479, national: 479, green: 404, yellow: 300 } },
    { number: 16, par: 4, strokeIndex: 8, yardsByTee: { gold: 384, blue: 357, white: 317, national: 317, green: 309, yellow: 174 } },
    { number: 17, par: 3, strokeIndex: 16, yardsByTee: { gold: 219, blue: 195, white: 179, national: 148, green: 148, yellow: 139 } },
    { number: 18, par: 4, strokeIndex: 4, yardsByTee: { gold: 446, blue: 414, white: 385, national: 341, green: 341, yellow: 247 } },
  ],
};

export const COURSES = [
  FOREST_CREEK_NORTH,
  FOREST_CREEK_SOUTH,
  PINEHURST_NO_1,
  PINEHURST_NO_2,
  PINEHURST_NO_3,
  PINEHURST_NO_4,
  PINEHURST_NO_5,
  PINEHURST_NO_6,
  PINEHURST_NO_7,
  PINEHURST_NO_8,
  PINEHURST_NO_9,
];

export function getCourseById(id: string): Course | undefined {
  return COURSES.find((c) => c.id === id);
}

// Default tee when a course is picked: "long" on Forest Creek, "white" where it
// exists (all Pinehurst courses), otherwise the first tee listed.
export function getDefaultTeeId(courseId: string): string {
  const course = getCourseById(courseId);
  if (!course) return "long";
  const ids = course.tees.map((t) => t.id);
  if (ids.includes("long")) return "long";
  if (ids.includes("white")) return "white";
  return ids[0];
}
