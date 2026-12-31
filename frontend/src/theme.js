import { extendTheme } from '@chakra-ui/react'

const config = {
  initialColorMode: 'light',
  useSystemColorMode: false,
}

const theme = extendTheme({
  config,
  fonts: {
    heading: `'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif`,
    body: `'Inter', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif`,
    mono: `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`,
    pixel: `'Plus Jakarta Sans', 'Inter', sans-serif`,
    arcade: `'Plus Jakarta Sans', 'Inter', sans-serif`,
    terminal: `'JetBrains Mono', monospace`,
  },
  colors: {
    palette: {
      blue: '#2563EB',
      orange: '#2563EB',
      yellow: '#374151',
      cream: '#F8FAFC',
    },
    brand: {
      50: '#f0f2ff',
      100: '#d9ddfc',
      200: '#b5bbf8',
      300: '#2563EB',
      400: '#6e79ec',
      500: '#2563EB',
      600: '#4350C8',
      700: '#333b90',
      800: '#262c6b',
      900: '#191c49',
    },
    orange: {
      50: '#fff5ed',
      100: '#fee3cf',
      200: '#fdc39e',
      300: '#fc9f69',
      400: '#fb8435',
      500: '#2563EB',
      600: '#DF6302',
      700: '#a34000',
      800: '#732c00',
      900: '#481900',
    },
    yellow: {
      50: '#fffcf0',
      100: '#fef5cc',
      200: '#fde799',
      300: '#fcd661',
      400: '#fbc538',
      500: '#374151',
      600: '#d4830a',
      700: '#a36104',
      800: '#734102',
      900: '#472600',
    },
    dark: {
      bg: '#0B0F19',
      card: '#111827',
      cardHover: '#1F2937',
      border: 'rgba(148, 163, 184, 0.16)',
      borderHover: 'rgba(37, 99, 235, 0.08)',
      surface: '#111827',
    },
  },
  styles: {
    global: (props) => ({
      'html, body': {
        bg: props.colorMode === 'dark' ? '#0B0F19' : '#FAFAFA',
        color: props.colorMode === 'dark' ? '#F8FAFC' : '#111827',
        fontSize: '14px',
        lineHeight: '1.55',
      },
      '*': {
        boxSizing: 'border-box',
      },
    }),
  },
  semanticTokens: {
    colors: {
      'arcade.bg': { default: '#FAFAFA', _dark: '#0B0F19' },
      'arcade.card': { default: '#FFFFFF', _dark: '#111827' },
      'arcade.cardHover': { default: '#F9FAFB', _dark: '#1F2937' },
      'arcade.cardBorder': { default: '#E5E7EB', _dark: 'rgba(148, 163, 184, 0.16)' },
      'arcade.surface': { default: '#FFFFFF', _dark: '#111827' },
      'arcade.text': { default: '#111827', _dark: '#F8FAFC' },
      'arcade.textMuted': { default: '#6B7280', _dark: '#94A3B8' },
      'arcade.subtle': { default: '#F9FAFB', _dark: 'rgba(37, 99, 235, 0.14)' },
    },
  },
  components: {
    Heading: {
      baseStyle: (props) => ({
        fontFamily: `'Plus Jakarta Sans', 'Inter', sans-serif`,
        fontWeight: '700',
        letterSpacing: '-0.02em',
        color: props.colorMode === 'dark' ? '#F8FAFC' : '#111827',
      }),
    },
    Card: {
      baseStyle: (props) => ({
        container: {
          bg: props.colorMode === 'dark' ? '#111827' : '#FFFFFF',
          color: props.colorMode === 'dark' ? '#F8FAFC' : '#111827',
          border: '1px solid',
          borderColor: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.16)' : '#E5E7EB',
          borderRadius: 'xl',
          boxShadow: props.colorMode === 'dark' ? '0 1px 3px rgba(0, 0, 0, 0.3)' : '0 1px 2px rgba(17, 24, 39, 0.04)',
          transition: 'all 0.15s ease',
          _hover: {
            borderColor: props.colorMode === 'dark' ? 'rgba(37, 99, 235, 0.45)' : '#D1D5DB',
          },
        },
      }),
    },
    Button: {
      baseStyle: {
        fontFamily: `'Inter', 'Plus Jakarta Sans', sans-serif`,
        fontWeight: '600',
        borderRadius: 'lg',
        letterSpacing: '0',
        textTransform: 'none',
        transition: 'all 0.15s ease',
      },
      variants: {
        solid: {
          bg: '#2563EB',
          color: '#FFFFFF',
          _hover: {
            bg: '#1D4ED8',
            transform: 'translateY(-1px)',
            boxShadow: '0 4px 12px rgba(37, 99, 235, 0.22)',
          },
          _active: {
            transform: 'translateY(0)',
          },
        },
        gradient: {
          bg: '#0F172A',
          color: '#FFFFFF',
          _hover: {
            bg: '#1E293B',
            transform: 'translateY(-1px)',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.18)',
          },
          _active: {
            transform: 'translateY(0)',
          },
        },
        retroOrange: {
          bg: '#2563EB',
          color: '#FFFFFF',
          _hover: {
            bg: '#DF6302',
            transform: 'translateY(-1px)',
            boxShadow: '0 4px 12px rgba(37, 99, 235, 0.08)',
          },
          _active: {
            transform: 'translateY(0)',
          },
        },
        retroYellow: {
          bg: '#374151',
          color: '#0F172A',
          fontWeight: '600',
          _hover: {
            bg: '#E89310',
            transform: 'translateY(-1px)',
          },
          _active: {
            transform: 'translateY(0)',
          },
        },
        ghost: (props) => ({
          color: props.colorMode === 'dark' ? '#CBD5E1' : '#475569',
          _hover: {
            bg: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.1)' : '#F1F5F9',
            color: props.colorMode === 'dark' ? '#F8FAFC' : '#0F172A',
          },
        }),
        outline: (props) => ({
          border: '1px solid',
          borderColor: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.25)' : '#CBD5E1',
          color: props.colorMode === 'dark' ? '#F8FAFC' : '#0F172A',
          bg: 'transparent',
          _hover: {
            bg: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.08)' : '#F8FAFC',
            borderColor: '#2563EB',
          },
        }),
      },
    },
    Badge: {
      baseStyle: {
        fontFamily: `'Inter', sans-serif`,
        borderRadius: 'md',
        px: 2,
        py: 0.5,
        fontWeight: '600',
        fontSize: 'xs',
        textTransform: 'none',
        letterSpacing: '0',
      },
    },
    Input: {
      variants: {
        outline: (props) => ({
          field: {
            bg: props.colorMode === 'dark' ? '#0B0F19' : '#FFFFFF',
            border: '1px solid',
            borderColor: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.22)' : '#E5E7EB',
            borderRadius: 'lg',
            color: props.colorMode === 'dark' ? '#F8FAFC' : '#111827',
            fontFamily: `'Inter', sans-serif`,
            _hover: {
              borderColor: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.4)' : '#D1D5DB',
            },
            _focus: {
              borderColor: '#2563EB',
              boxShadow: '0 0 0 1px #2563EB',
            },
          },
        }),
      },
    },
    Select: {
      variants: {
        outline: (props) => ({
          field: {
            bg: props.colorMode === 'dark' ? '#0B0F19' : '#FFFFFF',
            border: '1px solid',
            borderColor: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.22)' : '#E5E7EB',
            borderRadius: 'lg',
            color: props.colorMode === 'dark' ? '#F8FAFC' : '#111827',
            fontFamily: `'Inter', sans-serif`,
            _hover: {
              borderColor: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.4)' : '#D1D5DB',
            },
            _focus: {
              borderColor: '#2563EB',
              boxShadow: '0 0 0 1px #2563EB',
            },
          },
        }),
      },
    },
    Table: {
      variants: {
        simple: (props) => ({
          th: {
            fontFamily: `'Inter', sans-serif`,
            fontSize: 'xs',
            fontWeight: '600',
            color: props.colorMode === 'dark' ? '#94A3B8' : '#64748B',
            letterSpacing: '0.02em',
            textTransform: 'uppercase',
            borderColor: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.14)' : '#E2E8F0',
          },
          td: {
            borderColor: props.colorMode === 'dark' ? 'rgba(148, 163, 184, 0.1)' : '#F1F5F9',
          },
        }),
      },
    },
  },
})

export default theme
