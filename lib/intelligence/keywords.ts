export const OUTDATED_TECH_KEYWORDS: string[] = [
  'windows xp',
  'windows 7',
  'windows vista',
  'office 2010',
  'office 2013',
  'office 2016',
  'internet explorer',
  'ie11',
  'adobe flash',
  'silverlight',
  'lotus notes',
  'blackberry',
  'sharepoint 2013',
  'sharepoint 2010',
  'java 6',
  'java 7',
]

export const OUTDATED_POLICY_KEYWORDS: string[] = [
  'superseded',
  'replaced by',
  'see new version',
  'no longer valid',
  'interim policy',
  'temporary procedure',
  'pending review',
  'pre-gdpr',
  'pre-brexit',
  'legacy process',
  'deprecated',
  'do not use',
  'outdated',
  'obsolete',
  'archived version',
]

export const ORPHAN_SIGNALS: string[] = [
  'owner unknown',
  'tbc',
  'to be confirmed',
  'unassigned',
  'no owner',
  'pending assignment',
  'contact unknown',
]

export const VERSION_FILENAME_SIGNALS: string[] = [
  '_old',
  '_archive',
  '_backup',
  '_final_final',
  '_copy',
  'v1.',
  'v2.',
  '_draft',
  '_temp',
  'DO_NOT_USE',
]

export const OLD_YEAR_PATTERN: RegExp = /\b(201[0-9]|200[0-9]|199[0-9])\b/g
