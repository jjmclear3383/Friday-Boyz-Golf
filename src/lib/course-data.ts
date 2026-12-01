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

export const COURSES = [FOREST_CREEK_NORTH, FOREST_CREEK_SOUTH];

export function getCourseById(id: string): Course | undefined {
  return COURSES.find((c) => c.id === id);
}
