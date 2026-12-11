export const morphology = {
  'Body shape': ['Rounded', 'Angular', 'Elongated', 'Flattened', 'Ribbon-like'],
  Fins: ['Wing-like fins', 'Long dorsal fin'],
  Patterns: ['Striped', 'Spotted'],
  Texture: ['Spiny'],
  Anatomy: ['Transparent', 'Unusual appendages', 'Unusual head shape'],
};

const closeColours = new Set([
  'black:gray', 'blue:purple', 'brown:orange', 'gray:silver',
  'orange:red', 'orange:yellow', 'silver:white',
]);

export function palette(fish) {
  return fish.colors.map((colour) => ({
    colour,
    weight: fish.primaryColors?.includes(colour) ? 2 : 1,
  }));
}

export function colourSimilarity(left, right) {
  const match = (from, to) => from.reduce((sum, sample) => {
    const best = to.reduce((score, target) => {
      const pair = [sample.colour, target.colour].sort().join(':');
      const proximity = sample.colour === target.colour ? 1 : closeColours.has(pair) ? 0.4 : 0;
      return Math.max(score, proximity * (1 - 0.25 * Math.abs(sample.weight - target.weight)));
    }, 0);
    return sum + sample.weight * best;
  }, 0) / from.reduce((sum, sample) => sum + sample.weight, 0);
  return (match(left, right) + match(right, left)) / 2;
}

export function recommendations(fish, catalog) {
  const colours = palette(fish);
  const candidates = catalog.filter((other) => other.id !== fish.id).map((other) => {
    const shared = fish.traits.filter((trait) => other.traits.includes(trait));
    const shape = shared.filter((trait) => morphology['Body shape'].includes(trait)).length;
    return {
      fish: other,
      scores: {
        'Similar colours': colourSimilarity(colours, palette(other)),
        'Similar body shape': shape,
        'Related species': (fish.taxonomy.genus && fish.taxonomy.genus === other.taxonomy.genus) ? 2
          : Number(Boolean(fish.taxonomy.family && fish.taxonomy.family === other.taxonomy.family)),
        'Shared characteristics': shared.length - shape,
      },
    };
  });

  const selected = [];
  for (const reason of ['Related species', 'Similar colours', 'Similar body shape', 'Shared characteristics']) {
    const minimum = reason === 'Similar colours' ? 0.35 : 1;
    const best = candidates.reduce((pick, row) =>
      row.scores[reason] >= minimum && (!pick || row.scores[reason] > pick.scores[reason]) &&
      !selected.some((entry) => entry.fish === row.fish) ? row : pick, null);
    if (best) selected.push({ fish: best.fish, reason });
  }
  return selected;
}
