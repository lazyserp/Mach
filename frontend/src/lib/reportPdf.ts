import type {
  IntegrityEvent,
  ProctorReport,
  ProctorRiskBand,
  Scorecard,
  TranscriptTurn,
} from '../types/interview';

export interface ReportPdfInput {
  roleTitle: string;
  candidateName: string;
  isRecruiter: boolean;
  interviewType?: 'general' | 'technical' | 'ssb';
  scorecard: Scorecard | null;
  transcript: TranscriptTurn[];
  answerNotes?: Array<{ section: string; question: string; summary: string }>;
  integrityEvents?: IntegrityEvent[];
  proctorReport?: ProctorReport | null;
  closingNote?: string | null;
}

function sanitizeText(text: string): string {
  return (text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
}

function slugify(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function formatRecommendation(value: string, isRecruiter: boolean, isSsb = false): string {
  if (isSsb) {
    if (value === 'strong_hire') return 'Recommended';
    if (value === 'hire') return 'High Potential';
    if (value === 'lean_no_hire') return 'Needs OLQ Prep';
    return 'Early Stage';
  }
  if (!isRecruiter) {
    if (value === 'strong_hire') return 'Interview Ready';
    if (value === 'hire') return 'Solid Readiness';
    if (value === 'lean_no_hire') return 'Needs Deeper Prep';
    return 'Early Practice';
  }
  if (value === 'strong_hire') return 'Strong Hire';
  if (value === 'hire') return 'Hire';
  if (value === 'lean_no_hire') return 'Lean No Hire';
  if (value === 'no_hire') return 'No Hire';
  return value.replace(/_/g, ' ');
}

function formatRiskBand(band: ProctorRiskBand): string {
  if (band === 'likely') return 'Likely';
  if (band === 'possible') return 'Possible';
  return 'Unlikely';
}

export async function downloadInterviewReportPdf(input: ReportPdfInput): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 54;
  let y = 52;

  const ink: [number, number, number] = [20, 20, 24];
  const muted: [number, number, number] = [105, 108, 118];
  const accent: [number, number, number] = [155, 77, 118];
  const border: [number, number, number] = [226, 228, 234];
  const softBg: [number, number, number] = [247, 247, 250];

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 52;
    }
  };

  const drawDivider = (spaceBefore = 8, spaceAfter = 14) => {
    y += spaceBefore;
    ensureSpace(8);
    doc.setDrawColor(...border);
    doc.setLineWidth(0.75);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += spaceAfter;
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...accent);
    doc.text(sanitizeText(title).toUpperCase(), marginX, y);
    y += 14;
  };

  const drawWrappedText = (
    text: string,
    opts?: {
      size?: number;
      bold?: boolean;
      italic?: boolean;
      color?: [number, number, number];
      indent?: number;
      lineHeight?: number;
      after?: number;
    },
  ) => {
    const size = opts?.size ?? 10;
    const style = opts?.bold ? 'bold' : opts?.italic ? 'italic' : 'normal';
    const color = opts?.color ?? ink;
    const indent = opts?.indent ?? 0;
    const lineHeight = opts?.lineHeight ?? size * 1.45;
    const after = opts?.after ?? 8;

    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);

    const lines: string[] = doc.splitTextToSize(sanitizeText(text), contentWidth - indent);
    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      doc.text(line, marginX + indent, y);
      y += lineHeight;
    }
    y += after;
  };

  const {
    roleTitle,
    candidateName,
    isRecruiter,
    interviewType = 'general',
    scorecard,
    transcript,
    answerNotes = [],
    integrityEvents = [],
    proctorReport,
    closingNote,
  } = input;

  const isSsb = interviewType === 'ssb';
  const evidence = scorecard?.evidence ?? null;
  const resolvedProctor = proctorReport ?? scorecard?.proctor_report ?? null;

  // === Header ===
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...ink);
  doc.text('Mach', marginX, y);
  const machWidth = doc.getTextWidth('Mach');
  doc.setTextColor(...accent);
  doc.text('.', marginX + machWidth, y);

  const badgeLabel = isSsb
    ? 'SSB OLQ REPORT'
    : isRecruiter
      ? 'RECRUITER DOSSIER'
      : 'PRACTICE REPORT';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...muted);
  doc.text(badgeLabel, pageWidth - marginX, y - 2, { align: 'right' });

  y += 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...ink);
  doc.text(sanitizeText(`${candidateName || 'Candidate'} - ${roleTitle}`), marginX, y);

  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...muted);
  const dateStr = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  doc.text(`Generated ${dateStr}`, marginX, y);

  drawDivider(12, 16);

  // === Overall Score Summary Box ===
  const boxHeight = 72;
  ensureSpace(boxHeight + 12);
  doc.setFillColor(...softBg);
  doc.setDrawColor(...border);
  doc.roundedRect(marginX, y, contentWidth, boxHeight, 8, 8, 'FD');

  const scoreText = scorecard ? scorecard.overall_score_10.toFixed(1) : '--';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(...ink);
  doc.text(scoreText, marginX + 18, y + 42);
  const scoreW = doc.getTextWidth(scoreText);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(...muted);
  doc.text('/ 10', marginX + 22 + scoreW, y + 42);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text('OVERALL SCORE', marginX + 18, y + 58);

  const metaX = marginX + 150;
  if (scorecard) {
    const recLabel = formatRecommendation(scorecard.recommendation, isRecruiter, isSsb);
    const confPct = Math.round(scorecard.recommendation_confidence * 100);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...accent);
    doc.text(sanitizeText(`${recLabel} (${confPct}% confidence)`), metaX, y + 28);

    const concretePct = Math.round(scorecard.concrete_examples_prob * 100);
    const metaParts = [
      `Concrete Specifics: ${concretePct}%`,
      `Transcript Turns: ${transcript.length}`,
    ];
    if (isRecruiter && resolvedProctor) {
      metaParts.push(
        `Proctor Risk: ${formatRiskBand(resolvedProctor.risk_band)} (${resolvedProctor.overall_score}/100)`,
      );
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...muted);
    doc.text(sanitizeText(metaParts.join('  |  ')), metaX, y + 48);
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...muted);
    doc.text('Scorecard not available yet.', metaX, y + 38);
  }

  y += boxHeight + 20;

  // === Rubric Breakdown ===
  if (scorecard && scorecard.rubric_scores.length > 0) {
    drawSectionHeading(isSsb ? 'OLQ Breakdown' : 'Rubric Breakdown');
    for (const item of scorecard.rubric_scores) {
      ensureSpace(30);
      const ratio = item.max_score > 0 ? Math.max(0, Math.min(1, item.score / item.max_score)) : 0;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...ink);
      doc.text(sanitizeText(item.criterion), marginX, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...muted);
      doc.text(`${item.score.toFixed(1)} / ${item.max_score}`, pageWidth - marginX, y, {
        align: 'right',
      });

      y += 6;
      doc.setFillColor(232, 234, 240);
      doc.roundedRect(marginX, y, contentWidth, 5, 2.5, 2.5, 'F');
      if (ratio > 0) {
        doc.setFillColor(...accent);
        doc.roundedRect(marginX, y, Math.max(6, contentWidth * ratio), 5, 2.5, 2.5, 'F');
      }
      y += 18;
    }
    drawDivider(2, 14);
  }

  // === Executive Summary ===
  if (evidence?.executive_summary) {
    drawSectionHeading('Executive Summary');
    drawWrappedText(evidence.executive_summary, { size: 10, after: 10 });
    drawDivider(2, 14);
  }

  // === Strengths & Gaps ===
  if (evidence && (evidence.strengths.length > 0 || evidence.gaps.length > 0)) {
    drawSectionHeading('Evidence-Backed Signal');

    if (evidence.strengths.length > 0) {
      drawWrappedText('Strengths', { size: 10, bold: true, color: [24, 121, 78], after: 4 });
      for (const s of evidence.strengths) {
        drawWrappedText(`- ${s.point}`, { size: 9.5, indent: 6, after: s.quote ? 2 : 6 });
        if (s.quote) {
          drawWrappedText(`"${s.quote}"`, {
            size: 9,
            italic: true,
            color: muted,
            indent: 16,
            after: 6,
          });
        }
      }
      y += 4;
    }

    if (evidence.gaps.length > 0) {
      drawWrappedText('Gaps & Risks', { size: 10, bold: true, color: [180, 52, 52], after: 4 });
      for (const g of evidence.gaps) {
        drawWrappedText(`- ${g.point}`, { size: 9.5, indent: 6, after: g.quote ? 2 : 6 });
        if (g.quote) {
          drawWrappedText(`"${g.quote}"`, {
            size: 9,
            italic: true,
            color: muted,
            indent: 16,
            after: 6,
          });
        }
      }
    }
    drawDivider(4, 14);
  }

  // === Resume-vs-Interview Consistency ===
  if (evidence && evidence.consistency_checks.length > 0) {
    drawSectionHeading(isSsb ? 'PIQ-vs-Interview Consistency' : 'Resume-vs-Interview Consistency');
    for (const item of evidence.consistency_checks) {
      const verdict = item.verdict.toUpperCase();
      drawWrappedText(`[${verdict}] ${item.claim}`, { size: 9.5, bold: true, after: 2 });
      drawWrappedText(item.evidence, { size: 9, color: muted, indent: 8, after: 8 });
    }
    drawDivider(2, 14);
  }

  // === Proctor Integrity (Recruiter Only) ===
  if (isRecruiter && (resolvedProctor || integrityEvents.length > 0)) {
    drawSectionHeading('Mach Proctor - Session Integrity');
    if (resolvedProctor) {
      drawWrappedText(
        `Outside Assistance: ${formatRiskBand(resolvedProctor.risk_band)} (${resolvedProctor.overall_score}/100) - ${resolvedProctor.summary}`,
        { size: 9.5, bold: true, after: 6 },
      );
      for (const sig of resolvedProctor.signals) {
        drawWrappedText(
          `${sig.label}: ${formatRiskBand(sig.band)} (${sig.score}/100) - ${sig.reason}`,
          { size: 9, color: muted, indent: 8, after: 4 },
        );
      }
    }
    if (integrityEvents.length > 0) {
      y += 4;
      drawWrappedText(`Flagged Events (${integrityEvents.length}):`, {
        size: 9.5,
        bold: true,
        after: 4,
      });
      for (const ev of integrityEvents.slice(0, 20)) {
        const detail = ev.detail ? ` - ${ev.detail}` : '';
        drawWrappedText(`- [${(ev.severity || 'medium').toUpperCase()}] ${ev.event}${detail}`, {
          size: 8.5,
          color: muted,
          indent: 8,
          after: 3,
        });
      }
    }
    drawDivider(4, 14);
  }

  // === Suggested Follow-Ups / Prep Focus ===
  if (evidence && evidence.suggested_followups.length > 0) {
    drawSectionHeading(
      isSsb
        ? 'Top Actionable Fixes for Next SSB'
        : isRecruiter
          ? 'Suggested Round-2 Follow-Ups'
          : 'Recommended Prep Focus',
    );
    evidence.suggested_followups.forEach((q, idx) => {
      drawWrappedText(`${idx + 1}. ${q}`, { size: 9.5, indent: 6, after: 5 });
    });
    drawDivider(4, 14);
  }

  // === Closing Note ===
  if (closingNote) {
    drawSectionHeading('Interviewer Summary');
    drawWrappedText(closingNote, { size: 9.5, after: 8 });
    drawDivider(2, 14);
  }

  // === Question-by-Question Notes (Recruiter Only) ===
  if (isRecruiter && answerNotes.length > 0) {
    drawSectionHeading('Question-by-Question Notes');
    for (const note of answerNotes) {
      drawWrappedText(`[${note.section}] ${note.question}`, { size: 9.5, bold: true, after: 2 });
      drawWrappedText(note.summary, { size: 9, color: muted, indent: 8, after: 8 });
    }
    drawDivider(2, 14);
  }

  // === Verbatim Transcript ===
  drawSectionHeading('Verbatim Transcript');
  if (transcript.length === 0) {
    drawWrappedText('No transcript turns recorded.', { size: 9.5, color: muted });
  } else {
    for (const turn of transcript) {
      const speakerLabel = turn.speaker === 'mach' ? 'Mach' : candidateName || 'Candidate';
      const speakerColor: [number, number, number] = turn.speaker === 'mach' ? accent : ink;
      drawWrappedText(speakerLabel, { size: 9, bold: true, color: speakerColor, after: 1 });
      drawWrappedText(turn.text, { size: 9.5, indent: 8, after: 8 });
    }
  }

  // === Page Footers ===
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    doc.text('Mach. AI Interview Report - For human review only', marginX, pageHeight - 26);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 26, {
      align: 'right',
    });
  }

  const namePart = slugify(candidateName || 'candidate');
  const rolePart = slugify(roleTitle || 'interview');
  doc.save(`mach-report-${namePart}-${rolePart}.pdf`);
}
