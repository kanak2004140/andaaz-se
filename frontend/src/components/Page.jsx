import { motion } from 'framer-motion'
import { useEffect } from 'react'

export default function Page({ children, className = '', title }) {
  useEffect(() => {
    document.title = title ? `${title} · Andaaz Se` : 'Andaaz Se – Bharat ka Family Cookbook'
  }, [title])
  return (
    <motion.main
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.32, ease: [0.2, 0.7, 0.2, 1] }}
      className={`flex-1 ${className}`}
    >
      {children}
    </motion.main>
  )
}
