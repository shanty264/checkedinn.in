
const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwTx3jEBk-zeE5VxsSTeBu-y6oSqPxXXHkbqyEujF2q8VKvtYrLCt8pW3MPpevAE4Ir/exec";

const menuButton = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');

if (menuButton && navLinks) {
  menuButton.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.textContent = open ? '×' : '☰';
  });

  document.querySelectorAll('.nav-links a').forEach(link => {
    link.addEventListener('click', () => {
      navLinks.classList.remove('open');
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.textContent = '☰';
    });
  });
}

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

const form = document.getElementById('interestForm');
const submitButton = document.getElementById('submitButton');
const message = document.getElementById('formMessage');

let activeRequestId = null;
let submissionTimer = null;

function showFormMessage(text, type) {
  message.textContent = text;
  message.className = 'form-message ' + (type || '');
}

if (form) {
  form.addEventListener('submit', function(event) {
    event.preventDefault();

    if (!form.reportValidity()) return;
    if (activeRequestId) return;

    if (!GOOGLE_SCRIPT_URL.startsWith(
      'https://script.google.com/macros/s/'
    )) {
      showFormMessage('Registration service is unavailable.', 'error');
      return;
    }

    activeRequestId = (
      window.crypto && crypto.randomUUID
    ) ? crypto.randomUUID() :
      'ci-' + Date.now() + '-' +
      Math.random().toString(36).slice(2);

    document.getElementById('requestId').value =
      activeRequestId;

    form.action = GOOGLE_SCRIPT_URL;
    form.target = 'checkedinnSubmitFrame';

    submitButton.disabled = true;
    submitButton.textContent = 'Submitting...';

    showFormMessage('Please wait. Submitting your registration...', '');

    // Submit into the hidden iframe.
    HTMLFormElement.prototype.submit.call(form);

    // Allow sufficient time for Google Apps Script.
    submissionTimer = setTimeout(() => {
      if (activeRequestId) {
        activeRequestId = null;
        submitButton.disabled = false;
        submitButton.innerHTML =
          'Try again <span>→</span>';

        showFormMessage(
          'We could not receive confirmation. Your submission may already have been saved. Please check your email before trying again.',
          'error'
        );
      }
    }, 60000);
  });
}

window.addEventListener('message', function(event) {
  const data = event.data;

  if (
    !data ||
    data.type !== 'checkedinn-registration' ||
    !activeRequestId ||
    data.requestId !== activeRequestId
  ) return;

  clearTimeout(submissionTimer);
  activeRequestId = null;
  submitButton.disabled = false;

  if (data.status === 'success') {
    form.reset();
    submitButton.innerHTML =
      'Express my interest <span>→</span>';

    showFormMessage(
      'Thank you! Your interest has been registered successfully. We will share CheckedInn launch updates with you.',
      'success'
    );

  } else if (data.status === 'duplicate') {
    submitButton.innerHTML =
      'Express my interest <span>→</span>';

    showFormMessage(
      'This email address is already registered.',
      'error'
    );

  } else {
    submitButton.innerHTML =
      'Try again <span>→</span>';

    showFormMessage(
      data.message || 'Registration could not be completed.',
      'error'
    );
  }
});
