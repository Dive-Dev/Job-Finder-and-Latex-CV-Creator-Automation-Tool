import React from 'react'
import ReactDOM from 'react-dom/client'
import { ChakraProvider, ColorModeScript } from '@chakra-ui/react'
import theme from './theme'
import App from './App'
import './index.css'

if (!localStorage.getItem('jobpulse_minimal_white_v1')) {
  localStorage.setItem('chakra-ui-color-mode', 'light')
  localStorage.setItem('jobpulse_minimal_white_v1', '1')
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ColorModeScript initialColorMode={theme.config.initialColorMode} />
    <ChakraProvider theme={theme}>
      <App />
    </ChakraProvider>
  </React.StrictMode>
)
