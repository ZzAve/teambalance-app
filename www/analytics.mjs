import { init } from './plausible.js'
import { plausibleConfig } from './analytics-config.mjs'

const config = plausibleConfig(document.querySelector('meta[name="plausible-domain"]')?.content)
if (config) init(config)
