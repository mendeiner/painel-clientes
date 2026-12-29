// 6.9.9 One icon per engine / service in the flows. The services use their own colours so they are told apart at a glance;
//   everything of the panel's own is a navy line drawing. Always decorative: the name is written next to it.
const ln = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' }
const I = {
  notion: <><rect x="3.5" y="3.5" width="17" height="17" rx="2.5" fill="#fff" stroke="#111" strokeWidth="1.8" /><path d="M8.5 16.5v-9l7 9v-9" fill="none" stroke="#111" strokeWidth="2" strokeLinejoin="round" /></>,
  instagram: <><rect x="3" y="3" width="18" height="18" rx="5.5" fill="#D62976" /><circle cx="12" cy="12" r="4" fill="none" stroke="#fff" strokeWidth="1.9" /><circle cx="16.9" cy="7.1" r="1.2" fill="#fff" /></>,
  youtube: <><rect x="2" y="5" width="20" height="14" rx="4" fill="#F00" /><path d="m10 8.8 5.6 3.2-5.6 3.2z" fill="#fff" /></>,
  tiktok: <><rect x="3" y="3" width="18" height="18" rx="5" fill="#111" /><path d="M13 7v7.2a2.6 2.6 0 1 1-2.6-2.6M13 7c.3 1.9 1.6 3 3.4 3.1" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" /></>,
  google: <path d="M20 12.2c0-.6 0-1-.1-1.5H12v3h4.5a4.8 4.8 0 1 1-1.4-5.1l2.1-2.1A8 8 0 1 0 20 12.2z" fill="#4285F4" />,
  claude: <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" stroke="#D97757" strokeWidth="2.4" strokeLinecap="round" />,
  n8n: <><path d="M7 12h3.5c2.5 0 1.500-5 4.500-5M10.500 12c2.500 0 1.500 5 4.500 5" fill="none" stroke="#EA4B71" strokeWidth="1.900" /><circle cx="5" cy="12" r="2.400" fill="#EA4B71" /><circle cx="17.500" cy="7" r="2.400" fill="#EA4B71" /><circle cx="17.500" cy="17" r="2.400" fill="#EA4B71" /></>,
  pc: <path {...ln} d="M4 4.500h16v11H4zM9 20h6M12 15.500V20" />,
  celular: <path {...ln} d="M7.500 3h9v18h-9zM11 18h2" />,
  servidor: <path {...ln} d="M4 4.500h16v6H4zM4 13.500h16v6H4zM7.500 7.500h.01M7.500 16.500h.01" />,
  relogio: <><circle {...ln} cx="12" cy="12" r="8.500" /><path {...ln} d="M12 7.500V12l3 2" /></>,
  voce: <path {...ln} d="M9 11.500V5a1.500 1.500 0 0 1 3 0v5.500l5 1.200a2 2 0 0 1 1.500 2.300l-.8 4.500a2 2 0 0 1-2 1.500h-4.200a2 2 0 0 1-1.600-.8L6 14.500a1.500 1.500 0 0 1 2.300-1.900z" />,
  cliente: <><circle {...ln} cx="12" cy="8" r="3.800" /><path {...ln} d="M5 20c0-3.700 3-6 7-6s7 2.300 7 6" /></>,
  plano: <path {...ln} d="M4 5.500h16v14H4zM4 10h16M8.500 3.500v4M15.500 3.500v4M8 14.500h3" />,
  encher: <path {...ln} d="M4 5.5h16v14H4zM4 10h16M8.5 3.5v4M15.5 3.5v4M12 12v5M9.5 14.5h5" />,
  tarefa: <path {...ln} d="M10.500 6.500H20M10.500 12H20M10.500 17.500H20M4 6.500 5.300 8 8 5M4 12l1.300 1.500L8 10.500M4 17.500 5.300 19 8 16" />,
  memes: <><circle {...ln} cx="12" cy="12" r="8.500" /><path {...ln} d="M8 13.500c.8 2 2.200 3 4 3s3.200-1 4-3zM9 9.500h.01M15 9.500h.01" /></>,
  lupa: <><circle {...ln} cx="11" cy="11" r="6" /><path {...ln} d="m15.500 15.500 4.500 4.500" /></>,
  numeros: <path {...ln} d="M5 20v-7M12 20V5M19 20v-10" />,
  decisao: <path {...ln} d="M12 3.500 20.500 12 12 20.500 3.500 12zM12 9v3.500M12 15h.01" />,
  fim: <path {...ln} d="m5 12.500 4.500 4.500L19 7.500" />,
}
export default function FluxoIcone({ ic, size = 20, className = '' }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" data-ic={ic} className={`shrink-0 ${className}`}>{I[ic]}</svg>
}
