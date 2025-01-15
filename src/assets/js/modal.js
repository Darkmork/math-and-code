document.addEventListener('DOMContentLoaded', () => {
  // Obtener elementos del DOM
  const openModalBtn = document.getElementById('openModalBtn');
  const contactModal = document.getElementById('contactModal');
  const closeModalBtn = document.querySelector('.close-modal');

  // Verificar si los elementos existen
  if (openModalBtn && contactModal && closeModalBtn) {
    // Abrir el modal
    openModalBtn.addEventListener('click', () => {
      contactModal.style.display = 'flex';
    });

    // Cerrar el modal al hacer clic en la "X"
    closeModalBtn.addEventListener('click', () => {
      contactModal.style.display = 'none';
    });

    // Cerrar el modal al hacer clic fuera del contenido
    window.addEventListener('click', (event) => {
      if (event.target === contactModal) {
        contactModal.style.display = 'none';
      }
    });
  } else {
    console.error('No se encontraron los elementos del modal.');
  }
});
