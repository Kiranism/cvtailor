/**
 * "Wild" resume layouts for the import eval — the shapes real uploads take
 * that the app's own (single-column, tidy) templates don't:
 *  - sidebar: two columns (contact/skills/education left, experience right),
 *    which content-stream extraction interleaves line by line.
 *  - dense:   title and dates on one line with right-aligned dates, "▪"
 *    bullet glyphs, UPPERCASE headings, contact links as bare labels whose
 *    URL only exists in the link annotation.
 */
import {
  Document,
  Link,
  Page,
  StyleSheet,
  Text,
  View
} from '@react-pdf/renderer';
import type { TResumeEditFormValues } from '@/features/resume/utils/form-schema';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];
const fmt = (d?: string) => {
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(d ?? '');
  return m ? (m[2] ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : m[1]) : '';
};
const range = (a?: string, b?: string) =>
  `${fmt(a)} – ${b ? fmt(b) : 'Present'}`;
const bullets = (d?: string) =>
  (d ?? '')
    .split('\n')
    .map((l) => l.replace(/^- /, '').replace(/\*\*/g, '').trim())
    .filter(Boolean);
const url = (v?: string | null) =>
  v ? (v.startsWith('http') ? v : `https://${v}`) : '';

const s = StyleSheet.create({
  page: {
    fontSize: 9.5,
    fontFamily: 'Helvetica',
    padding: 28,
    lineHeight: 1.35
  },
  row: { flexDirection: 'row' },
  side: { width: 165, paddingRight: 16, borderRight: '1pt solid #ccc' },
  main: { flex: 1, paddingLeft: 16 },
  name: { fontSize: 20, fontFamily: 'Helvetica-Bold' },
  h: {
    fontSize: 10.5,
    fontFamily: 'Helvetica-Bold',
    marginTop: 10,
    marginBottom: 4
  },
  bold: { fontFamily: 'Helvetica-Bold' },
  muted: { color: '#555' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  bulletRow: { flexDirection: 'row', marginLeft: 6 },
  glyph: { width: 10 }
});

export function SidebarLayout({
  formData: r
}: {
  formData: TResumeEditFormValues;
}) {
  const pd = r.personal_details ?? {};
  return (
    <Document>
      <Page size='A4' style={s.page}>
        <View style={s.row}>
          <View style={s.side}>
            <Text style={s.name}>{pd.fname}</Text>
            <Text style={s.name}>{pd.lname}</Text>
            <Text style={[s.muted, { marginTop: 4 }]}>
              {pd.resume_job_title}
            </Text>
            <Text style={s.h}>Contact</Text>
            <Text>{pd.email}</Text>
            <Text>{pd.phone}</Text>
            <Text>
              {pd.city}, {pd.country}
            </Text>
            {pd.linkedin ? <Text>{pd.linkedin}</Text> : null}
            {pd.github ? <Text>{pd.github}</Text> : null}
            {pd.website ? <Text>{pd.website}</Text> : null}
            <Text style={s.h}>Skills</Text>
            {[
              ...(r.skills ?? []).map((x) => x.skill_name),
              ...(r.tools ?? []).map((x) => x.tool_name)
            ].map((k) => (
              <Text key={k}>{k}</Text>
            ))}
            <Text style={s.h}>Languages</Text>
            {(r.languages ?? []).map((l) => (
              <Text key={l.lang_name}>
                {l.lang_name} ({l.proficiency_level})
              </Text>
            ))}
            <Text style={s.h}>Education</Text>
            {(r.educations ?? []).map((e) => (
              <View key={e.school} style={{ marginBottom: 4 }}>
                <Text style={s.bold}>{e.school}</Text>
                <Text>
                  {e.degree}, {e.field}
                </Text>
                <Text style={s.muted}>{range(e.startDate, e.endDate)}</Text>
                {bullets(e.description).map((b) => (
                  <Text key={b}>{b}</Text>
                ))}
              </View>
            ))}
          </View>
          <View style={s.main}>
            {pd.summary ? (
              <>
                <Text style={[s.h, { marginTop: 0 }]}>Profile</Text>
                <Text>{pd.summary}</Text>
              </>
            ) : null}
            <Text style={s.h}>Experience</Text>
            {(r.jobs ?? []).map((j, i) => (
              <View key={i} style={{ marginBottom: 6 }}>
                <Text style={s.bold}>{j.jobTitle}</Text>
                <Text style={s.muted}>
                  {j.employer} · {j.city} · {range(j.startDate, j.endDate)}
                </Text>
                {bullets(j.description).map((b) => (
                  <View key={b} style={s.bulletRow}>
                    <Text style={s.glyph}>•</Text>
                    <Text style={{ flex: 1 }}>{b}</Text>
                  </View>
                ))}
              </View>
            ))}
            {(r.projects ?? []).length > 0 && <Text style={s.h}>Projects</Text>}
            {(r.projects ?? []).map((p) => (
              <View key={p.name} style={{ marginBottom: 4 }}>
                <Text style={s.bold}>
                  {p.name} — {p.link}
                </Text>
                {bullets(p.description).map((b) => (
                  <View key={b} style={s.bulletRow}>
                    <Text style={s.glyph}>•</Text>
                    <Text style={{ flex: 1 }}>{b}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </View>
      </Page>
    </Document>
  );
}

export function DenseLayout({
  formData: r
}: {
  formData: TResumeEditFormValues;
}) {
  const pd = r.personal_details ?? {};
  const links = (['linkedin', 'github', 'website'] as const).filter(
    (k) => pd[k]
  );
  return (
    <Document>
      <Page size='LETTER' style={s.page}>
        <Text style={[s.name, { textAlign: 'center' }]}>
          {`${pd.fname} ${pd.lname}`.toUpperCase()}
        </Text>
        <View style={[s.row, { justifyContent: 'center', marginTop: 3 }]}>
          <Text>
            {pd.city}, {pd.country} | {pd.phone} | {pd.email}
            {links.length ? ' | ' : ''}
          </Text>
          {links.map((k, i) => (
            <Link key={k} src={url(pd[k])}>
              <Text>
                {k === 'linkedin'
                  ? 'LinkedIn'
                  : k === 'github'
                    ? 'GitHub'
                    : 'Portfolio'}
                {i < links.length - 1 ? ' | ' : ''}
              </Text>
            </Link>
          ))}
        </View>
        {pd.summary ? (
          <>
            <Text style={s.h}>PROFESSIONAL SUMMARY</Text>
            <Text>{pd.summary}</Text>
          </>
        ) : null}
        <Text style={s.h}>EXPERIENCE</Text>
        {(r.jobs ?? []).map((j, i) => (
          <View key={i} style={{ marginBottom: 5 }}>
            <View style={s.between}>
              <Text style={s.bold}>
                {j.employer} — {j.jobTitle}
              </Text>
              <Text>{range(j.startDate, j.endDate)}</Text>
            </View>
            {bullets(j.description).map((b) => (
              <View key={b} style={s.bulletRow}>
                <Text style={s.glyph}>▪</Text>
                <Text style={{ flex: 1 }}>{b}</Text>
              </View>
            ))}
          </View>
        ))}
        <Text style={s.h}>EDUCATION</Text>
        {(r.educations ?? []).map((e) => (
          <View key={e.school}>
            <View style={s.between}>
              <Text style={s.bold}>
                {e.school} — {e.degree} {e.field}
              </Text>
              <Text>{range(e.startDate, e.endDate)}</Text>
            </View>
            {bullets(e.description).map((b) => (
              <Text key={b}>{b}</Text>
            ))}
          </View>
        ))}
        {(r.projects ?? []).length > 0 && <Text style={s.h}>PROJECTS</Text>}
        {(r.projects ?? []).map((p) => (
          <View key={p.name}>
            <Link src={url(p.link)}>
              <Text style={s.bold}>{p.name}</Text>
            </Link>
            {bullets(p.description).map((b) => (
              <View key={b} style={s.bulletRow}>
                <Text style={s.glyph}>▪</Text>
                <Text style={{ flex: 1 }}>{b}</Text>
              </View>
            ))}
          </View>
        ))}
        <Text style={s.h}>SKILLS</Text>
        <Text>
          <Text style={s.bold}>Core: </Text>
          {(r.skills ?? []).map((x) => x.skill_name).join(' · ')}
        </Text>
        <Text>
          <Text style={s.bold}>Tools: </Text>
          {(r.tools ?? []).map((x) => x.tool_name).join(' · ')}
        </Text>
        <Text>
          <Text style={s.bold}>Languages: </Text>
          {(r.languages ?? [])
            .map((l) => `${l.lang_name} (${l.proficiency_level})`)
            .join(', ')}
        </Text>
      </Page>
    </Document>
  );
}
