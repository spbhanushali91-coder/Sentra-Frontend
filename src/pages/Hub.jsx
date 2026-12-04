export default function Hub() {
  return (
    <div>
      <h1>Awareness hub</h1>
      <div className="grid">
        <div className="card">
          <h2>Campus policies</h2>
          <ul>
            <li>Anti-harassment and anti-ragging policy</li>
            <li>Code of conduct for students and staff</li>
            <li>Anonymous reporting and non-retaliation policy</li>
            <li>Data privacy statement</li>
          </ul>
          <p className="mu">Replace with links to your institution’s documents.</p>
        </div>
        <div className="card">
          <h2>Helplines</h2>
          <ul>
            <li><strong>Emergency:</strong> 112</li>
            <li><strong>Tele-MANAS (mental health):</strong> 14416</li>
            <li><strong>Women helpline:</strong> 1091</li>
            <li><strong>Campus security:</strong> add your number</li>
            <li><strong>Student counsellor:</strong> add your number</li>
          </ul>
        </div>
        <div className="card">
          <h2>Safety tips</h2>
          <ul>
            <li>Save screenshots and dates before reporting online abuse.</li>
            <li>Report early; small issues are easier to fix.</li>
            <li>Do not confront someone if you feel unsafe.</li>
            <li>Tell a trusted person where you are going after dark.</li>
            <li>Keep valuables with you in shared spaces.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
