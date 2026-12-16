// Original syllable tables for generated names.

export const NAME_STARTS = [
  'Ar', 'Bel', 'Cor', 'Dra', 'El', 'Fen', 'Gal', 'Hes', 'Ith', 'Kae', 'Lor', 'Mir', 'Nor',
  'Or', 'Pel', 'Quor', 'Ry', 'Sel', 'Tav', 'Ul', 'Vex', 'Wyn', 'Xan', 'Zer', 'Ash', 'Bryn',
  'Cael', 'Dun', 'Eos', 'Ghal', 'Hal', 'Jor', 'Kes', 'Lum', 'Mor', 'Nym', 'Oph', 'Rhe',
  'Sor', 'Thal', 'Ves', 'Yr',
] as const

export const NAME_MIDDLES = ['a', 'e', 'i', 'o', 'u', 'an', 'el', 'ir', 'or', 'ae', 'is', 'ur', 'en', 'ya'] as const

export const NAME_ENDS = [
  'ra', 'th', 'nis', 'dor', 'lux', 'mar', 'vos', 'ia', 'on', 'eth', 'ax', 'ros', 'ine',
  'um', 'is', 'ar', 'ex', 'yn', 'os', 'el', 'ant', 'ix', 'ore', 'una',
] as const

/** Chance that a name gets a middle syllable (three syllables instead of two). */
export const NAME_MIDDLE_CHANCE = 0.35

/** Syllables for each species' empire names (star names keep the tables above). The Aurel Concord uses those too. */
export const SPECIES_NAMES = {
  brood: {
    starts: ['Zix', 'Thrak', 'Skra', 'Kchi', 'Vesh', 'Ixa', 'Chth', 'Rak', 'Zzu', 'Tik', 'Ssk', 'Grak', 'Xith', 'Kza'],
    middles: ['a', 'i', 'ik', 'ak', 'ss', 'ch'],
    ends: ['ix', 'ak', 'ssa', 'ith', 'zz', 'ka', 'rik', 'ch', 'ax', 'kesh'],
  },
  lithari: {
    starts: ['Ae', 'Ilu', 'Qua', 'Sil', 'Ory', 'Lum', 'Vael', 'Thy', 'Cyr', 'Opa', 'Seri', 'Ith', 'Ela', 'Yss'],
    middles: ['a', 'e', 'i', 'ae', 'ys', 'el'],
    ends: ['thar', 'lith', 'ys', 'ine', 'al', 'ion', 'eth', 'ari', 'yne', 'ael'],
  },
  tidebound: {
    starts: ['Mar', 'Nau', 'Ul', 'Wae', 'Sol', 'Thal', 'Lur', 'Ond', 'Pela', 'Cor', 'Mae', 'Yr', 'Oa', 'Nel'],
    middles: ['u', 'o', 'ea', 'ui', 'al', 'ae'],
    ends: ['ua', 'oth', 'ine', 'eau', 'lun', 'ira', 'oa', 'ul', 'ris', 'enne'],
  },
  choir: {
    starts: ['Ax', 'Vek', 'Nul', 'Cor', 'Tek', 'Zen', 'Syn', 'Ord', 'Hex', 'Dyn', 'Kor', 'Ver', 'Oct', 'Prax'],
    middles: ['o', 'i', 'ax', 'on', 'e'],
    ends: ['on', 'ex', 'ar', 'ix', 'um', 'oid', 'ax', 'os', 'yn', 'ode'],
  },
} as const
