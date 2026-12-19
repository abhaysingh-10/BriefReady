type IconProps = {
  className?: string;
};

export function WhatsAppIcon({ className = "h-4 w-4 shrink-0" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#25D366"
        d="M12 2C6.48 2 2 6.38 2 11.78c0 1.85.53 3.58 1.45 5.06L2 22l5.33-1.4A10.1 10.1 0 0 0 12 21.56c5.52 0 10-4.38 10-9.78S17.52 2 12 2Z"
      />
      <path
        fill="#FFFFFF"
        d="M16.95 14.66c-.22-.11-1.31-.64-1.51-.71-.2-.07-.35-.11-.5.11-.15.22-.57.71-.7.86-.13.15-.26.17-.48.06-.22-.11-.94-.34-1.79-1.08-.66-.58-1.11-1.3-1.24-1.52-.13-.22-.01-.34.1-.45.1-.1.22-.26.33-.39.11-.13.15-.22.22-.37.07-.15.04-.28-.02-.39-.06-.11-.5-1.18-.69-1.62-.18-.43-.37-.37-.5-.38h-.43c-.15 0-.39.06-.59.28-.2.22-.77.75-.77 1.82s.79 2.11.9 2.26c.11.15 1.56 2.36 3.78 3.31.53.23.94.36 1.26.46.53.17 1.01.14 1.39.09.42-.06 1.31-.53 1.5-1.04.18-.51.18-.95.13-1.04-.06-.09-.2-.15-.43-.26Z"
      />
    </svg>
  );
}

export function SlackIcon({ className = "h-4 w-4 shrink-0" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#E01E5A"
        d="M5.5 15.2a2 2 0 1 1-2-2h2v2Zm1 0a2 2 0 1 1 4 0v5a2 2 0 1 1-4 0v-5Z"
      />
      <path
        fill="#36C5F0"
        d="M8.8 5.5a2 2 0 1 1 2-2v2h-2Zm0 1a2 2 0 1 1 0 4h-5a2 2 0 1 1 0-4h5Z"
      />
      <path
        fill="#2EB67D"
        d="M18.5 8.8a2 2 0 1 1 2 2h-2v-2Zm-1 0a2 2 0 1 1-4 0v-5a2 2 0 1 1 4 0v5Z"
      />
      <path
        fill="#ECB22E"
        d="M15.2 18.5a2 2 0 1 1-2 2v-2h2Zm0-1a2 2 0 1 1 0-4h5a2 2 0 1 1 0 4h-5Z"
      />
    </svg>
  );
}

export function EmailIcon({ className = "h-4 w-4 shrink-0" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect
        x="2.5"
        y="4.5"
        width="19"
        height="15"
        rx="2.5"
        fill="#FFFFFF"
        stroke="#EA4335"
        strokeWidth="1.9"
      />
      <path
        fill="none"
        stroke="#EA4335"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m3.5 6.2 8.5 6.3 8.5-6.3"
      />
    </svg>
  );
}

export function PdfFileIcon({ className = "h-4 w-4 shrink-0" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#FEE2E2"
        stroke="#DC2626"
        strokeWidth="1.7"
        strokeLinejoin="round"
        d="M6 2.5h8.2L19 7.3V20a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4A1.5 1.5 0 0 1 6 2.5Z"
      />
      <path fill="#FCA5A5" d="M14 2.5v4.8h5" />
      <rect x="3" y="12.2" width="14.5" height="6.8" rx="1.4" fill="#DC2626" />
      <text
        x="10.25"
        y="17.1"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="5.2"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        PDF
      </text>
    </svg>
  );
}

export function DocxFileIcon({ className = "h-4 w-4 shrink-0" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#DBEAFE"
        stroke="#2563EB"
        strokeWidth="1.7"
        strokeLinejoin="round"
        d="M6 2.5h8.2L19 7.3V20a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4A1.5 1.5 0 0 1 6 2.5Z"
      />
      <path fill="#93C5FD" d="M14 2.5v4.8h5" />
      <rect x="3" y="12.2" width="14.5" height="6.8" rx="1.4" fill="#2563EB" />
      <text
        x="10.25"
        y="17.1"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="5.1"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        DOC
      </text>
    </svg>
  );
}

export function ImageFileIcon({ className = "h-4 w-4 shrink-0" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect
        x="2.8"
        y="3.8"
        width="18.4"
        height="16.4"
        rx="2.6"
        fill="#ECFDF5"
        stroke="#059669"
        strokeWidth="1.8"
      />
      <circle cx="8.3" cy="9.2" r="1.7" fill="#10B981" />
      <path
        fill="#059669"
        d="m5.2 18 4.4-4.7 2.8 2.7 3.2-3.9 3.6 5.9H5.2Z"
      />
    </svg>
  );
}
