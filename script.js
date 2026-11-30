const menuButton = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');
menuButton.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.textContent = open ? '×' : '☰';
});
document.querySelectorAll('.nav-links a').forEach(link => link.addEventListener('click', () => {
  navLinks.classList.remove('open');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.textContent = '☰';
}));
document.getElementById('year').textContent = new Date().getFullYear();

document.getElementById('interestForm').addEventListener('submit', function(event) {
  event.preventDefault();
  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const role = document.getElementById('role').value;
  const subject = encodeURIComponent('CheckedInn early access interest');
  const body = encodeURIComponent(`Hello CheckedInn team,\n\nI would like to express interest in CheckedInn early access.\n\nName: ${name}\nEmail: ${email}\nRole: ${role}\n\nPlease share launch updates.\n`);
  document.getElementById('formMessage').textContent = 'Your email app will open with your details. Send the email to complete your enquiry.';
  window.location.href = `mailto:hello@checkedinn.in?subject=${subject}&body=${body}`;
});
