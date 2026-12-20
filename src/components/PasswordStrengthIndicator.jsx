import React from 'react';

const LEVEL_STYLES = {
  1: {
    bar: 'bg-red-500',
    text: 'text-red-600 dark:text-red-400',
  },
  2: {
    bar: 'bg-amber-500',
    text: 'text-amber-600 dark:text-amber-400',
  },
  3: {
    bar: 'bg-blue-500',
    text: 'text-blue-600 dark:text-blue-400',
  },
  4: {
    bar: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
};

function evaluatePasswordStrength(password) {
  if (!password) {
    return { score: 0, label: '', hint: '' };
  }

  if (password.length < 6) {
    return {
      score: 1,
      label: 'Weak',
      hint: 'Use at least 6 characters',
    };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const varietyCount = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;

  const isTrivial =
    /(.)\1{3,}/.test(password) ||
    /^(?:123456|12345678|password|qwerty|abcdef)/i.test(password);

  if (isTrivial) {
    return {
      score: 1,
      label: 'Weak',
      hint: 'Avoid repeated or common sequences',
    };
  }

  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (varietyCount >= 2) points += 1;
  if (varietyCount >= 3) points += 1;
  if (varietyCount === 4) points += 1;

  let score = 1;
  let label = 'Weak';
  if (points >= 4) {
    score = 4;
    label = 'Strong';
  } else if (points === 3) {
    score = 3;
    label = 'Good';
  } else if (points === 2) {
    score = 2;
    label = 'Fair';
  }

  let hint = '';
  if (score < 4) {
    if (password.length < 8) {
      hint = 'Use 8+ characters for better strength';
    } else if (!hasUpper || !hasLower) {
      hint = 'Mix uppercase and lowercase letters';
    } else if (!hasDigit) {
      hint = 'Add a number';
    } else if (!hasSymbol) {
      hint = 'Add a symbol (e.g. !@#)';
    } else {
      hint = 'Use 12+ characters for Strong';
    }
  }

  return { score, label, hint };
}

const PasswordStrengthIndicator = ({ password }) => {
  const { score, label, hint } = evaluatePasswordStrength(password);

  if (!password) {
    return null;
  }

  const style = LEVEL_STYLES[score] || LEVEL_STYLES[1];

  return (
    <div className="mt-1.5 space-y-1" aria-live="polite">
      <div className="grid grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={`h-1 rounded-full transition-colors duration-200 ${
              segment <= score ? style.bar : 'bg-zinc-200 dark:bg-zinc-800'
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-zinc-500 dark:text-zinc-400 truncate">
          {hint || 'Great password'}
        </span>
        <span className={`font-medium shrink-0 ${style.text}`}>
          {label}
        </span>
      </div>
    </div>
  );
};

export default PasswordStrengthIndicator;
