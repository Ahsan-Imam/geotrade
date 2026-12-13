import React from 'react';

/**
 * Trigger headline: opens the real article when the scan supplied a link.
 * Older saved trades have no link/source and render as plain text.
 */
export default function HeadlineLink({ trade }) {
  const text = trade.triggerLink ? (
    <a
      href={trade.triggerLink}
      target="_blank"
      rel="noopener noreferrer"
      onMouseDown={e => e.stopPropagation()} // don't start a card swipe
      onTouchStart={e => e.stopPropagation()}
      style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 2 }}
    >
      {trade.triggerHeadline} ↗
    </a>
  ) : trade.triggerHeadline;

  return (
    <>
      {text}
      {trade.triggerSource && <span style={{ opacity: 0.7 }}> – {trade.triggerSource}</span>}
    </>
  );
}
