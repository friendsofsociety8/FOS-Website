document.addEventListener('DOMContentLoaded', () => {
  // 1. Dynamic Copyright Year
  const yearSpan = document.getElementById('year');
  if (yearSpan) {
    yearSpan.textContent = new Date().getFullYear();
  }

  // 2. Mobile Navigation Toggle
  const menuToggle = document.getElementById('menuToggle');
  const navigation = document.getElementById('navigation');

  if (menuToggle && navigation) {
    menuToggle.addEventListener('click', () => {
      const isExpanded = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', !isExpanded);
      navigation.classList.toggle('open');
    });

    // Close menu when clicking navigation links on mobile
    navigation.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        if (navigation.classList.contains('open')) {
          navigation.classList.remove('open');
          menuToggle.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

  // 3. Interactive Contact Form Mailto Handler
  const contactForm = document.getElementById('contactForm');
  const formMessage = document.getElementById('formMessage');

  if (contactForm) {
    contactForm.addEventListener('submit', (event) => {
      event.preventDefault();

      const name = document.getElementById('name').value.trim();
      const email = document.getElementById('email').value.trim();
      const interest = document.getElementById('interest').value;
      const message = document.getElementById('message').value.trim();

      if (!name || !email || !interest || !message) {
        if (formMessage) {
          formMessage.style.color = '#d9534f';
          formMessage.textContent = 'Please complete all required fields.';
        }
        return;
      }

      // Format Mailto Query String
      const recipient = 'ofsocietyfriends@gmail.com';
      const subject = encodeURIComponent(`FOS Enquiry: ${interest} - ${name}`);
      const body = encodeURIComponent(
        `Name: ${name}\nEmail: ${email}\nInterest: ${interest}\n\nMessage:\n${message}`
      );

      const mailtoUrl = `mailto:${recipient}?subject=${subject}&body=${body}`;

      // Open user's preferred email client
      window.location.href = mailtoUrl;

      if (formMessage) {
        formMessage.style.color = '#2e7d32';
        formMessage.textContent = 'Opening your email client to send enquiry...';
      }
    });
  }
});