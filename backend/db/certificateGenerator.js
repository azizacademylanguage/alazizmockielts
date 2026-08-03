// Generates an IELTS-style Test Report Form (TRF) PDF for a completed attempt.
// Visually modeled on the real IELTS TRF layout: header, candidate details box,
// test results row (Listening/Reading/Writing/Speaking/Overall/CEFR), and stamps.
const PDFDocument = require('pdfkit');

const INK = '#1a1a1a';
const DIM = '#555555';
const LINE = '#999999';
const PALE_BG = '#F4F4F0';
const ACCENT = '#C8102E'; // IELTS-style red accent for the wordmark

function labelValue(doc, x, y, label, value, opts = {}) {
  doc.fillColor(DIM).font('Helvetica').fontSize(8).text(label.toUpperCase(), x, y, { characterSpacing: 0.3 });
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(opts.size || 11).text(value || '—', x, y + 11, { width: opts.width });
}

function generateCertificatePdf({
  studentName,
  birthDate,
  birthYear,
  testTitle,
  testDate,
  centreNumber,
  candidateNumber,
  country,
  firstLanguage,
  listeningBand,
  readingBand,
  writingBand,
  speakingBand,
  overallBand,
  cefrLevel,
  certificateId,
}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 80;
      const left = 40;

      // ============ Outer border ============
      doc.rect(left, 40, pageWidth, doc.page.height - 80).lineWidth(1.2).stroke(LINE);

      let y = 60;

      // ============ Header ============
      doc.fillColor(ACCENT).font('Helvetica-Bold').fontSize(30).text('IELTS', left + 20, y, { characterSpacing: 0.5 });
      doc.fillColor(INK).font('Helvetica').fontSize(13).text('Test Report Form', left + 20, y + 34);

      doc.roundedRect(left + pageWidth - 130, y + 6, 110, 24, 3).lineWidth(1).stroke(LINE);
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text('ACADEMIC', left + pageWidth - 130, y + 13, { width: 110, align: 'center' });

      y += 62;
      doc.moveTo(left + 20, y).lineTo(left + pageWidth - 20, y).lineWidth(0.8).stroke(LINE);
      y += 10;

      doc.fillColor(DIM).font('Helvetica-Oblique').fontSize(7.5).text(
        'NOTE  Admission to undergraduate and post-graduate courses should be based on the ACADEMIC Reading and Writing Modules. ' +
        'GENERAL TRAINING Reading and Writing Modules are best designed to test the full range of language skills required for professional purposes. ' +
        'It is recommended that the candidate\'s Listening ability will also be indicated in this Test Report Form to be re-assessed after two years from the date of the test.',
        left + 20, y, { width: pageWidth - 40, lineGap: 1.5 }
      );

      y += 40;

      // ============ Centre / Date / Candidate Number row ============
      const col1 = left + 20, col2 = left + 20 + (pageWidth - 40) / 3, col3 = left + 20 + 2 * (pageWidth - 40) / 3;
      labelValue(doc, col1, y, 'Centre Number', 'ALZ-001', { width: (pageWidth - 40) / 3 - 10 });
      labelValue(doc, col2, y, 'Date', testDate, { width: (pageWidth - 40) / 3 - 10 });
      labelValue(doc, col3, y, 'Candidate Number', certificateId, { width: (pageWidth - 40) / 3 - 10 });

      y += 36;
      doc.moveTo(left + 20, y).lineTo(left + pageWidth - 20, y).lineWidth(0.8).stroke(LINE);
      y += 14;

      // ============ Candidate Details ============
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text('Candidate Details', left + 20, y);
      y += 20;

      const nameParts = (studentName || '').trim().split(/\s+/);
      const firstName = nameParts.slice(0, -1).join(' ') || nameParts[0] || '';
      const familyName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';

      // photo placeholder box (right side)
      const photoW = 80, photoH = 96;
      doc.rect(left + pageWidth - 20 - photoW, y, photoW, photoH).lineWidth(1).stroke(LINE);
      doc.fillColor(DIM).font('Helvetica').fontSize(7).text('PHOTO', left + pageWidth - 20 - photoW, y + photoH / 2 - 4, { width: photoW, align: 'center' });

      const detailWidth = pageWidth - 40 - photoW - 20;
      labelValue(doc, left + 20, y, 'Family Name', familyName || studentName, { width: detailWidth });
      y += 30;
      labelValue(doc, left + 20, y, 'First Name', firstName, { width: detailWidth });
      y += 30;
      labelValue(doc, left + 20, y, 'Candidate ID', certificateId, { width: detailWidth });

      y += 44;

      const formattedBirthDate = birthDate
        ? new Date(birthDate).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : (birthYear ? `01/01/${birthYear}` : null);
      labelValue(doc, left + 20, y, 'Date of Birth', formattedBirthDate || '—', { width: (pageWidth - 40) / 3 - 10 });
      labelValue(doc, left + 20 + (pageWidth - 40) / 3, y, 'Sex (M/F)', '—', { width: (pageWidth - 40) / 3 - 10 });
      labelValue(doc, left + 20 + 2 * (pageWidth - 40) / 3, y, 'Scheme Code', 'Private Candidate', { width: (pageWidth - 40) / 3 - 10 });

      y += 34;
      labelValue(doc, left + 20, y, 'Country or Region of Origin', country || '—', { width: (pageWidth - 40) / 2 - 10 });
      y += 30;
      labelValue(doc, left + 20, y, 'Country of Nationality', country || '—', { width: (pageWidth - 40) / 2 - 10 });
      y += 30;
      labelValue(doc, left + 20, y, 'First Language', firstLanguage || '—', { width: (pageWidth - 40) / 2 - 10 });

      y += 42;
      doc.moveTo(left + 20, y).lineTo(left + pageWidth - 20, y).lineWidth(0.8).stroke(LINE);
      y += 16;

      // ============ Test Results ============
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text('Test Results', left + 20, y);
      y += 24;

      const results = [
        { label: 'Listening', value: listeningBand },
        { label: 'Reading', value: readingBand },
        { label: 'Writing', value: writingBand },
        { label: 'Speaking', value: speakingBand },
      ];
      const resultColW = (pageWidth - 40 - 180) / 4;
      results.forEach((r, i) => {
        const rx = left + 20 + i * resultColW;
        doc.fillColor(DIM).font('Helvetica').fontSize(8.5).text(r.label.toUpperCase(), rx, y, { width: resultColW - 8, align: 'center' });
        doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(r.value != null ? Number(r.value).toFixed(1) : '—', rx, y + 14, { width: resultColW - 8, align: 'center' });
      });

      // Overall Band Score (highlighted box)
      const obX = left + 20 + 4 * resultColW + 10;
      const obW = 90;
      doc.roundedRect(obX, y - 6, obW, 46, 4).lineWidth(1.4).stroke(INK);
      doc.fillColor(DIM).font('Helvetica-Bold').fontSize(8).text('OVERALL BAND SCORE', obX, y, { width: obW, align: 'center' });
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(overallBand != null ? Number(overallBand).toFixed(1) : '—', obX, y + 14, { width: obW, align: 'center' });

      const cefrX = obX + obW + 10;
      const cefrW = pageWidth - 40 - 4 * resultColW - obW - 20;
      doc.fillColor(DIM).font('Helvetica').fontSize(8.5).text('CEFR LEVEL', cefrX, y, { width: cefrW, align: 'center' });
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(cefrLevel || '—', cefrX, y + 14, { width: cefrW, align: 'center' });

      y += 56;
      doc.moveTo(left + 20, y).lineTo(left + pageWidth - 20, y).lineWidth(0.8).stroke(LINE);
      y += 14;

      // ============ Administrator Comments ============
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(10).text('Administrator Comments', left + 20, y);
      y += 16;
      doc.rect(left + 20, y, pageWidth - 40, 50).lineWidth(0.8).stroke(LINE);
      doc.fillColor(DIM).font('Helvetica-Oblique').fontSize(8.5).text(
        testTitle ? `Result generated for ${testTitle}.` : '',
        left + 26, y + 6, { width: pageWidth - 52 }
      );

      y += 70;

      // ============ Stamps row ============
      const stampY = y;
      const stampW = (pageWidth - 40) / 2 - 10;

      doc.fillColor(DIM).font('Helvetica').fontSize(8).text('Administrator\'s Signature', left + 20, stampY + 40);
      doc.fillColor(DIM).font('Helvetica').fontSize(8).text('Date', left + 20, stampY + 58);
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(9).text(testDate, left + 60, stampY + 58);

      doc.circle(left + 20 + stampW - 45, stampY + 20, 26).lineWidth(1).stroke(LINE);
      doc.fillColor(DIM).font('Helvetica-Bold').fontSize(7).text('AL-AZIZ', left + 20 + stampW - 71, stampY + 12, { width: 52, align: 'center' });
      doc.fillColor(DIM).font('Helvetica').fontSize(6).text('MOCK TEST', left + 20 + stampW - 71, stampY + 22, { width: 52, align: 'center' });

      doc.fillColor(DIM).font('Helvetica').fontSize(7).text('Centre stamp', left + 20 + stampW - 71, stampY + 50, { width: 52, align: 'center' });

      const rightStampX = left + 20 + stampW + 20;
      doc.circle(rightStampX + stampW - 45, stampY + 20, 26).lineWidth(1).stroke(LINE);
      doc.fillColor(DIM).font('Helvetica-Bold').fontSize(7).text('VALID', rightStampX + stampW - 71, stampY + 16, { width: 52, align: 'center' });
      doc.fillColor(DIM).font('Helvetica-Bold').fontSize(7).text('MOCK', rightStampX + stampW - 71, stampY + 25, { width: 52, align: 'center' });
      doc.fillColor(DIM).font('Helvetica').fontSize(7).text('Validation stamp', rightStampX + stampW - 71, stampY + 50, { width: 52, align: 'center' });

      y = stampY + 74;
      doc.moveTo(left + 20, y).lineTo(left + pageWidth - 20, y).lineWidth(0.8).stroke(LINE);
      y += 12;

      // ============ Footer ============
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(9).text('AL-AZIZ IELTS MOCK TEST', left + 20, y);
      y += 16;
      doc.fillColor(DIM).font('Helvetica-Oblique').fontSize(8).text(
        'This is a mock test report generated by AL-AZIZ IELTS Mock Test for practice purposes only. It is not an official IELTS Test Report Form and has ' +
        'no validity with IELTS, British Council, IDP, or Cambridge Assessment English.',
        left + 20, y, { width: pageWidth - 40, lineGap: 2 }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateCertificatePdf };
