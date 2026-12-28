const pieces = {
  p: '<path d="M13 38Q20 31 20 23A8 8 0 1 1 28 23Q28 31 35 38Z"/><path d="M18 25H30" class="trim"/>',
  r: '<path d="M10 7H17V13H21V7H27V13H31V7H38V18L33 22L34 34L38 38H10L14 34L15 22L10 18Z"/><path d="M12 18H36M15 22H33M14 34H34" class="trim"/>',
  b: '<circle cx="24" cy="7" r="3"/><path d="M12 38Q19 32 18 29C8 22 16 15 24 9C32 15 40 22 30 29Q29 32 36 38Z"/><path d="M17 29H31M16 33H32M29 14L23 22" class="trim"/>',
  n: '<path d="M11 38C12 30 23 29 22 21L14 27L7 24L9 19L16 10L16 5L23 9L26 5C36 10 40 17 37 38Z"/><path d="M27 12Q36 19 32 32M11 22L12 21" class="trim"/><circle cx="19" cy="15" r="1.6" class="eye"/>',
  k: '<path d="M24 4V15M19 8H29" stroke-width="3.8"/><path d="M13 31C-3 16 13 11 20 17Q24 9 28 17C35 11 51 16 35 31L36 38H12Z"/><path d="M13 30Q24 26 35 30M13 34Q24 30 35 34M20 18L24 27L28 18" class="trim"/>',
  q:
    '<path d="M6 14L16 23L15 10L22 22L24 7L27 22L34 10L33 23L42 14L35 31L36 38H12L13 31Z"/><path d="M13 30Q24 26 35 30M13 34Q24 30 35 34" class="trim"/>' +
    [
      [6, 14],
      [15, 10],
      [24, 7],
      [34, 10],
      [42, 14],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`)
      .join(""),
};

export function piece(type, color) {
  return `<svg class="ch-piece ${color}" viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.1">${pieces[type]}<path d="M10 42Q8 37 14 36H34Q40 37 38 42Z"/><path d="M13 39H35" class="trim" stroke-width="1.2"/></svg>`;
}
