import { buildColorfulText, createLiquidOrb, el, ICONS, showToast } from './dom';

const STORAGE_KEYS = ['buki_workshop_draft_v1', 'buki_local_stats_v1'] as const;

export function openLegalModal(onClearLocalData?: () => void): void {
  let closing = false;
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close();
  };
  const close = (): void => {
    if (closing) return;
    closing = true;
    document.removeEventListener('keydown', onKeyDown);
    backdrop.classList.add('is-closing');
    window.setTimeout(() => {
      backdrop.remove();
    }, 170);
  };
  document.addEventListener('keydown', onKeyDown);

  const clearLocalData = (): void => {
    try {
      for (const key of STORAGE_KEYS) {
        localStorage.removeItem(key);
      }
      onClearLocalData?.();
      showToast('Tarayıcıdaki tüm yerel Buki taslak ve sayaç verileri silindi.');
    } catch {
      showToast('Yerel veriler temizlenemedi.');
    }
  };

  const heading = el('h2', { className: 'envelope-title' });
  heading.appendChild(buildColorfulText('Yasal, KVKK ve Gizlilik', 'words'));

  const scrollBody = el('div', { className: 'modal-scroll-body' }, [
    el('div', { className: 'legal-section' }, [
      el('h3', { text: '1. Gizlilik ve KVKK Aydınlatması (6698 Sayılı Kanun)' }),
      el('p', {
        text: 'Buki; kullanıcı hesabı, reklam çerezi, davranışsal takip veya üçüncü taraf analitik aracı kullanmaz. Statik paylaşım modunda (#b=...) buket içeriğiniz hiçbir sunucuya gönderilmez; veriler yalnızca tarayıcınızda işlenir ve paylaştığınız bağlantının adres parçasında saklanır. İsteğe bağlı sunucu modunda ise spam koruması için yalnızca günlük tuzlanmış SHA-256 IP özeti kullanılır, ham IP adresi saklanmaz.',
      }),
    ]),
    el('div', { className: 'legal-section' }, [
      el('h3', { text: '2. Kullanım Koşulları ve İçerik Sorumluluğu (5651 / UGC)' }),
      el('p', {
        text: 'Buki, ticari amaç gütmeyen ücretsiz ve açık kaynaklı (MIT Lisansı) bir yaratıcı araçtır ve "olduğu gibi (AS IS)" sunulur. Buket notu, isim, serbest çizim veya paylaşılan harici bağlantılar tamamen kullanıcı tarafından oluşturulur; hukuka aykırı, hakaret, tehdit, kişisel veri ihlali veya telif ihlali içeren metinlerden doğan tüm sorumluluk içeriği oluşturan kullanıcıya aittir.',
      }),
    ]),
    el('div', { className: 'legal-section' }, [
      el('h3', { text: '3. Telif Hakları ve Üçüncü Taraf Markalar' }),
      el('p', {
        text: 'Tüm 3B botanik çizim algoritmaları, piksel çiçekçi karakteri ve Web Audio sentez melodileri sıfırdan üretilmiş özgün kodlardır; telifli görsel veya ses dosyası barındırılmaz. Yazı tipleri (Sour Gummy, Plus Jakarta Sans, Caveat) SIL Open Font License (OFL 1.1) kapsamındadır. YouTube™, Spotify™, WhatsApp™, GitHub® ve Cloudflare® ilgili şirketlerin tescilli markalarıdır; Buki hiçbir üçüncü taraf ses/video içeriğini indirmez veya yeniden dağıtmaz. İsteğe bağlı oynatıcılar yalnızca kullanıcının açık tıklamasıyla (click-to-load) yüklenir.',
      }),
    ]),
    el('div', { className: 'legal-section' }, [
      el('h3', { text: '4. Hak İhlali / İçerik Kaldırma ve Güvenlik Bildirimi' }),
      el('p', {
        text: 'Telif, kişilik hakkı veya güvenlik açığı bildirimleri için açık kaynak depo üzerindeki güvenlik/bildirim kanalından doğrudan ulaşabilirsiniz.',
      }),
    ]),
  ]);

  const card = el('div', { className: 'modal-card' }, [
    heading,
    scrollBody,
    el('div', { className: 'modal-footer inline-row' }, [
      el(
        'button',
        {
          className: 'btn btn-ghost btn-sm',
          type: 'button',
          onClick: clearLocalData,
        },
        ['Yerel Verileri Temizle'],
      ),
      el(
        'a',
        {
          className: 'btn btn-ghost btn-sm',
          href: 'https://github.com/enessivil/buki/security',
          target: '_blank',
          rel: 'noopener noreferrer',
        },
        ['Güvenlik & Bildirim'],
      ),
      el(
        'button',
        {
          className: 'btn btn-primary btn-sm',
          type: 'button',
          onClick: close,
        },
        [createLiquidOrb(ICONS.shield, 12), 'Anladım'],
      ),
    ]),
  ]);

  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', 'Yasal, KVKK ve Gizlilik');
  card.style.display = 'flex';
  card.style.flexDirection = 'column';
  card.style.gap = '12px';

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      onClick: (ev) => {
        if (ev.target === backdrop) close();
      },
    },
    [card],
  );

  document.body.appendChild(backdrop);
}
