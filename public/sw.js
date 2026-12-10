// Service Worker — roda em segundo plano, mesmo com o site fechado.
// Escuta notificações push e as exibe na tela do celular/computador.

self.addEventListener('push', (event) => {
  let dados = { titulo: 'Central de Ajuda', corpo: 'Você tem uma nova mensagem.', url: '/central' }
  try { dados = { ...dados, ...event.data.json() } } catch {}

  event.waitUntil(
    self.registration.showNotification(dados.titulo, {
      body: dados.corpo,
      icon: '/SOMA_PRIME.png',
      badge: '/SOMA_PRIME.png',
      data: { url: dados.url },
      vibrate: [100, 50, 100],
    })
  )
})

// Ao clicar na notificação, abre (ou foca) a aba do portal
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url || '/central'
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
      for (const cliente of lista) {
        if (cliente.url.includes('/central') && 'focus' in cliente) return cliente.focus()
      }
      if (clients.openWindow) return clients.openWindow(url)
    })
  )
})