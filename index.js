import { DouyinMessageService } from './lib/service.js'
import { mountRoutes } from './lib/routes.js'

export const name = 'dsh-douyin-message'

/** The HTTP API is the only Host surface this plugin needs. */
export const inject = ['webServer']

/**
 * Host half: creates the Douyin session/automation service, mounts the
 * same-origin API used by the settings page, and starts account restore.
 * Everything is owned by one effect so plugin unload (or profile change)
 * stops the engine and the long connection.
 */
export function apply(ctx) {
  const service = new DouyinMessageService(ctx)
  ctx.effect(() => {
    let disposeRoutes
    try {
      disposeRoutes = mountRoutes(ctx.webServer, service)
    } catch (error) {
      ctx.logger?.error?.(`[dsh-douyin-message] 路由挂载失败: ${error instanceof Error ? error.message : String(error)}`)
      throw error
    }
    service.start()
    return () => {
      try {
        service.stop()
      } finally {
        disposeRoutes?.()
      }
    }
  }, 'dsh-douyin-message')
}
