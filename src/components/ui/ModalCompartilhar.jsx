import { useState } from 'react'
import styles from './ModalCompartilhar.module.css'

/**
 * Modal reutilizável para compartilhar um link (boas-vindas, cadastro, preferências).
 * Props:
 *  - titulo: título do modal (ex: "Link de boas-vindas")
 *  - url: o link gerado
 *  - mensagem: o texto completo (com o link dentro) para copiar/enviar
 *  - onFechar: callback para fechar
 */
export default function ModalCompartilhar({ titulo, url, mensagem, onFechar }) {
  const [copiado, setCopiado] = useState(null) // 'link' | 'mensagem' | null

  async function copiar(texto, tipo) {
    try { await navigator.clipboard.writeText(texto) } catch {}
    setCopiado(tipo)
    setTimeout(() => setCopiado(null), 2000)
  }

  function whatsapp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(mensagem)}`, '_blank')
  }

  return (
    <>
      <div className={styles.backdrop} onClick={onFechar} />
      <div className={styles.modal}>
        <div className={styles.header}>
          <h3 className={styles.titulo}>{titulo}</h3>
          <button className={styles.fechar} onClick={onFechar}>✕</button>
        </div>

        {/* Link em destaque */}
        <div className={styles.linkBox}>
          <span className={styles.linkTexto}>{url}</span>
        </div>

        {/* Preview da mensagem */}
        <p className={styles.previewLabel}>Prévia da mensagem</p>
        <div className={styles.preview}>{mensagem}</div>

        {/* Ações */}
        <div className={styles.acoes}>
          <button className={styles.btnAcao} onClick={() => copiar(url, 'link')}>
            {copiado === 'link' ? '✓ Copiado!' : '🔗 Copiar link'}
          </button>
          <button className={styles.btnAcao} onClick={() => copiar(mensagem, 'mensagem')}>
            {copiado === 'mensagem' ? '✓ Copiado!' : '📋 Copiar mensagem'}
          </button>
          <button className={styles.btnWhatsapp} onClick={whatsapp}>
            💬 WhatsApp
          </button>
        </div>
      </div>
    </>
  )
}