/**
 * Country & Location Utilities for Karyanande AI
 * Intelligent country detection, normalization, filtering, and sorting.
 */

// Common Country flag emojis and aliases
export const COUNTRY_META = {
  'India': { flag: '🇮🇳', aliases: ['india', 'bengaluru', 'bangalore', 'hyderabad', 'pune', 'mumbai', 'delhi', 'new delhi', 'ncr', 'noida', 'gurgaon', 'gurugram', 'chennai', 'kolkata', 'kochi', 'cochin', 'ernakulam', 'trivandrum', 'thiruvananthapuram', 'ahmedabad', 'surat', 'vadodara', 'jaipur', 'indore', 'bhopal', 'chandigarh', 'bhubaneswar', 'coimbatore', 'madurai', 'mysore', 'mangalore', 'nagpur', 'nashik', 'lucknow', 'kanpur', 'patna', 'guwahati', 'visakhapatnam', 'vijayawada', 'karnataka', 'tamil nadu', 'telangana', 'maharashtra', 'kerala', 'gujarat', 'rajasthan', 'madhya pradesh', 'uttar pradesh', 'west bengal', 'odisha', 'punjab', 'haryana', 'andhra pradesh', 'assam', 'bihar', 'goa'] },
  'United States': { flag: '🇺🇸', aliases: ['united states', 'usa', 'u.s.', 'us', 'san francisco', 'california', 'new york', 'seattle', 'austin', 'texas', 'boston', 'chicago', 'los angeles', 'washington', 'bay area', 'ny', 'ca', 'tx', 'wa'] },
  'United Kingdom': { flag: '🇬🇧', aliases: ['united kingdom', 'uk', 'u.k.', 'london', 'manchester', 'cambridge', 'edinburgh', 'england', 'scotland', 'belfast'] },
  'Canada': { flag: '🇨🇦', aliases: ['canada', 'toronto', 'vancouver', 'montreal', 'ottawa', 'waterloo', 'ontario', 'british columbia', 'quebec', 'alberta'] },
  'Germany': { flag: '🇩🇪', aliases: ['germany', 'deutschland', 'berlin', 'munich', 'münchen', 'muenchen', 'frankfurt', 'hamburg', 'cologne', 'köln', 'koeln', 'stuttgart', 'düsseldorf', 'dusseldorf', 'leipzig', 'dresden', 'karlsruhe', 'heidelberg', 'aachen', 'nuremberg', 'nürnberg', 'erlangen', 'walldorf', 'bonn', 'essen', 'dortmund', 'hannover', 'hanover', 'bremen', 'mannheim', 'freiburg', 'darmstadt', 'ulm', 'regensburg', 'potsdam', 'jena', 'bavaria', 'bayern', 'baden-württemberg', 'baden-wuerttemberg', 'nrw', 'north rhine-westphalia', 'nordrhein-westfalen', 'hesse', 'hessen', 'saxony', 'sachsen', 'lower saxony', 'niedersachsen', 'dach'] },
  'Netherlands': { flag: '🇳🇱', aliases: ['netherlands', 'holland', 'amsterdam', 'rotterdam', 'utrecht', 'the hague', 'eindhoven'] },
  'Singapore': { flag: '🇸🇬', aliases: ['singapore'] },
  'Australia': { flag: '🇦🇺', aliases: ['australia', 'sydney', 'melbourne', 'brisbane', 'perth'] },
  'Ireland': { flag: '🇮🇪', aliases: ['ireland', 'dublin', 'cork', 'galway'] },
  'France': { flag: '🇫🇷', aliases: ['france', 'paris', 'lyon'] },
  'Poland': { flag: '🇵🇱', aliases: ['poland', 'polska', 'warsaw', 'krakow', 'wroclaw'] },
  'Switzerland': { flag: '🇨🇭', aliases: ['switzerland', 'zurich', 'geneva', 'basel'] },
  'Japan': { flag: '🇯🇵', aliases: ['japan', 'tokyo', 'osaka'] },
  'Spain': { flag: '🇪🇸', aliases: ['spain', 'barcelona', 'madrid', 'valencia'] },
  'Sweden': { flag: '🇸🇪', aliases: ['sweden', 'stockholm', 'gothenburg'] },
  'Remote / Global': { flag: '🌐', aliases: ['remote', 'worldwide', 'global', 'anywhere', 'wfh', 'work from home'] },
}

/**
 * Extracts a normalized country name and flag from a freeform location string.
 * e.g. "Bengaluru, Karnataka, India" -> "India"
 *      "San Francisco Bay Area (or Remote U.S.)" -> "United States"
 *      "Remote - USA" -> "United States"
 *      "London, United Kingdom" -> "United Kingdom"
 *      "Remote" -> "Remote / Global"
 */
export function detectCountry(locationStr) {
  if (!locationStr || typeof locationStr !== 'string') return 'Remote / Global'
  const loc = locationStr.toLowerCase().trim()
  if (!loc) return 'Remote / Global'

  // Specific check for explicit country mentions first
  for (const [country, meta] of Object.entries(COUNTRY_META)) {
    if (country === 'Remote / Global') continue
    for (const alias of meta.aliases) {
      // Word boundary match or exact substring in comma parts
      const regex = new RegExp(`(^|[,\\/\\(\\)\\-\\s])${alias.replace('.', '\\.')}([,\\/\\(\\)\\-\\s]|$)`, 'i')
      if (regex.test(loc)) {
        return country
      }
    }
  }

  // If purely remote
  if (loc.includes('remote') || loc.includes('global') || loc.includes('anywhere') || loc.includes('worldwide')) {
    return 'Remote / Global'
  }

  // Fallback: extract last segment of comma-separated string
  const parts = locationStr.split(/[,/]/).map(p => p.trim()).filter(Boolean)
  if (parts.length > 0) {
    const lastPart = parts[parts.length - 1]
    if (lastPart.length >= 3 && !/^\d+$/.test(lastPart)) {
      return lastPart
    }
  }

  return 'Other'
}

/**
 * Returns flag emoji for a country
 */
export function getCountryFlag(country) {
  if (COUNTRY_META[country]?.flag) {
    return COUNTRY_META[country].flag
  }
  if (country === 'Remote / Global' || country === 'Remote') return '🌐'
  return '📍'
}

/**
 * Extracts unique countries from an array of jobs, sorted with occurrence counts
 */
export function getUniqueCountries(jobs = []) {
  const counts = {}
  jobs.forEach(j => {
    const c = detectCountry(j.location)
    counts[c] = (counts[c] || 0) + 1
  })

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1]) // highest count first
    .map(([country, count]) => ({
      country,
      count,
      flag: getCountryFlag(country),
      label: `${getCountryFlag(country)} ${country} (${count})`
    }))
}

export const MATCH_PERCENT_OPTIONS = [
  { label: 'All Match %', value: 'all' },
  { label: '≥ 50% Match', value: '50' },
  { label: '≥ 60% Match', value: '60' },
  { label: '≥ 70% Match', value: '70' },
  { label: '≥ 80% Match', value: '80' },
  { label: '≥ 90% Match', value: '90' }
]

/**
 * Robust filter and sort for jobs list
 * Supports:
 * - countryFilter: 'All' | 'India' | 'United States' | ...
 * - locationQuery: text substring search on location
 * - minMatch: 'all' | '50' | '60' | '70' | '80' | '90'
 * - sortBy: 'location_asc' | 'location_desc' | 'country_asc' | 'country_desc' | 'match_desc' | 'growth_desc' | 'date_desc' | 'company_asc' | 'title_asc'
 */
export function filterAndSortJobs(jobs = [], { countryFilter = 'All', locationQuery = '', minMatch = 'all', sortBy = 'date_desc' } = {}) {
  let result = [...jobs]

  // 1. Country Filter
  if (countryFilter && countryFilter !== 'All') {
    result = result.filter(j => {
      const detected = detectCountry(j.location)
      if (countryFilter === 'Remote' || countryFilter === 'Remote / Global') {
        return detected === 'Remote / Global' || (j.location || '').toLowerCase().includes('remote')
      }
      return detected.toLowerCase() === countryFilter.toLowerCase()
    })
  }

  // 2. Specific Location Substring Query
  if (locationQuery && locationQuery.trim()) {
    const q = locationQuery.trim().toLowerCase()
    result = result.filter(j => (j.location || '').toLowerCase().includes(q))
  }

  // 3. Match % Filter
  if (minMatch && minMatch !== 'all') {
    const threshold = parseFloat(minMatch)
    if (!isNaN(threshold)) {
      result = result.filter(j => {
        const score = parseFloat(j.match_score) || 0
        return score >= threshold
      })
    }
  }

  // 4. Sorting
  result.sort((a, b) => {
    switch (sortBy) {
      case 'location_asc': {
        const locA = (a.location || '').toLowerCase()
        const locB = (b.location || '').toLowerCase()
        return locA.localeCompare(locB)
      }
      case 'location_desc': {
        const locA = (a.location || '').toLowerCase()
        const locB = (b.location || '').toLowerCase()
        return locB.localeCompare(locA)
      }
      case 'country_asc': {
        const cA = detectCountry(a.location)
        const cB = detectCountry(b.location)
        return cA.localeCompare(cB)
      }
      case 'country_desc': {
        const cA = detectCountry(a.location)
        const cB = detectCountry(b.location)
        return cB.localeCompare(cA)
      }
      case 'match_desc':
        return (parseFloat(b.match_score) || 0) - (parseFloat(a.match_score) || 0)
      case 'match_asc':
        return (parseFloat(a.match_score) || 0) - (parseFloat(b.match_score) || 0)
      case 'growth_desc':
        return (parseFloat(b.growth_score || b.match_score) || 0) - (parseFloat(a.growth_score || a.match_score) || 0)
      case 'company_asc':
        return (a.company || '').localeCompare(b.company || '')
      case 'title_asc':
        return (a.title || '').localeCompare(b.title || '')
      case 'date_desc':
      default: {
        const dateA = new Date(a.created_at || a.applied_date || 0).getTime()
        const dateB = new Date(b.created_at || b.applied_date || 0).getTime()
        return dateB - dateA
      }
    }
  })

  return result
}

