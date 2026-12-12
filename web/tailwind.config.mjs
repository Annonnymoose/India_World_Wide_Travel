import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: '1.25rem',
        sm: '1.5rem',
        lg: '2rem',
        xl: '2.5rem',
      },
      screens: {
        '2xl': '1280px',
      },
    },
    extend: {
      colors: {
        surface: {
          canvas: '#FAF7F2',
          muted: '#EFE9DF',
          card: '#FFFFFF',
          dark: '#332218',
        },
        ink: {
          primary: '#231A14',
          muted: '#594D43',
          inverse: '#FAF7F2',
        },
        brand: {
          primary: '#A84323',
          'primary-hover': '#8B351A',
          accent: '#C68B36',
          trust: '#1F5E43',
        },
        border: {
          subtle: '#DDD4C6',
        },
      },
      fontFamily: {
        serif: ['"Fraunces"', 'Georgia', 'Cambria', '"Times New Roman"', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      fontSize: {
        'display-xl': ['clamp(2.35rem, 4.4vw, 3.6rem)', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
        'display-lg': ['clamp(1.85rem, 3vw, 2.65rem)', { lineHeight: '1.16', letterSpacing: '-0.015em' }],
        'heading-md': ['clamp(1.35rem, 2vw, 1.75rem)', { lineHeight: '1.25', letterSpacing: '-0.01em' }],
        'body-lg': ['1.125rem', { lineHeight: '1.7' }],
      },
      spacing: {
        'section-sm': '3.5rem',
        'section-md': '5rem',
        'section-lg': '6.5rem',
      },
      borderRadius: {
        card: '0.875rem',
        hero: '1.25rem',
        modal: '1rem',
        pill: '9999px',
      },
      boxShadow: {
        'warm-sm': '0 2px 10px -2px rgba(35, 26, 20, 0.06)',
        'warm-md': '0 10px 28px -6px rgba(35, 26, 20, 0.09)',
        'warm-lg': '0 20px 44px -10px rgba(35, 26, 20, 0.14)',
      },
      typography: ({ theme }) => ({
        sandstone: {
          css: {
            '--tw-prose-body': theme('colors.ink.primary'),
            '--tw-prose-headings': theme('colors.ink.primary'),
            '--tw-prose-lead': theme('colors.ink.muted'),
            '--tw-prose-links': theme('colors.brand.primary'),
            '--tw-prose-bold': theme('colors.ink.primary'),
            '--tw-prose-counters': theme('colors.brand.primary'),
            '--tw-prose-bullets': theme('colors.brand.accent'),
            '--tw-prose-hr': theme('colors.border.subtle'),
            '--tw-prose-quotes': theme('colors.ink.primary'),
            '--tw-prose-quote-borders': theme('colors.brand.accent'),
            '--tw-prose-captions': theme('colors.ink.muted'),
            h2: {
              fontFamily: theme('fontFamily.serif').join(', '),
              fontWeight: '600',
              marginTop: '2em',
              marginBottom: '0.75em',
            },
            h3: {
              fontFamily: theme('fontFamily.serif').join(', '),
              fontWeight: '600',
              marginTop: '1.5em',
              marginBottom: '0.5em',
            },
            a: {
              textDecoration: 'underline',
              textUnderlineOffset: '3px',
              fontWeight: '500',
              '&:hover': {
                color: theme('colors.brand.primary-hover'),
              },
            },
          },
        },
      }),
    },
  },
  plugins: [typography],
};
