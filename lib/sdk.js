import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

let sdkPromise

/**
 * Loads the Douyin desktop-IM SDK lazily so a missing optional dependency
 * never breaks plugin activation: the environment-check surface reports it.
 */
export async function loadDouyinSdk() {
  if (sdkPromise === undefined) {
    sdkPromise = import('@alemonjs/douyin/sdk').catch((error) => {
      sdkPromise = undefined
      throw new Error(
        `无法加载 @alemonjs/douyin/sdk：${error instanceof Error ? error.message : String(error)}。` +
          '请在插件目录执行 npm install --omit=dev。',
      )
    })
  }
  return sdkPromise
}

/**
 * True when the SDK's ESM entry resolves. `require.resolve` cannot be used
 * here: the package exports only the `import` condition.
 */
export function sdkResolvable() {
  try {
    if (typeof import.meta.resolve === 'function') {
      import.meta.resolve('@alemonjs/douyin/sdk')
      return true
    }
  } catch {
    return false
  }
  return false
}

export function sdkVersion() {
  try {
    if (typeof import.meta.resolve !== 'function') return ''
    const url = import.meta.resolve('@alemonjs/douyin/package.json')
    const pkg = JSON.parse(readFileSync(fileURLToPath(url), 'utf8'))
    return typeof pkg?.version === 'string' ? pkg.version : ''
  } catch {
    return ''
  }
}
