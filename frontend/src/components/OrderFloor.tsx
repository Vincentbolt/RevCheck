// Each station uses the same floor plane. The two path layouts share endpoints
// with the percentage positions in home-showcase.css.
const routes = [
  ['M19 15 H32 Q34 15 34 19 V34 Q34 38 36 38 H41 L50 48', 'M24 10 H46 Q48 10 48 12 V35'],
  ['M81 15 H68 Q66 15 66 19 V34 Q66 38 64 38 H59 L50 48', 'M76 10 H54 Q52 10 52 12 V35'],
  ['M50 48 H84', 'M50 35 H79 Q82 35 82 38 V54 L76 60'],
  ['M50 48 L59 58 H64 Q66 58 66 62 V77 Q66 81 68 81 H81', 'M50 35 H93 Q97 35 97 38 V81 Q97 85 92 85 H76'],
  ['M50 48 L41 58 H36 Q34 58 34 62 V77 Q34 81 32 81 H19', 'M50 35 H7 Q3 35 3 38 V81 Q3 85 8 85 H24'],
  ['M50 48 H16', 'M50 35 H21 Q18 35 18 38 V54 L24 60'],
];

// The verification step receives both source documents. Finance follows changes.
const connections = [[0], [1], [0, 1], [2], [3], [3, 4], [4, 5]];

export function Signals({ step, active }: { step: number; active: boolean }) {
  return (
    <svg className="rc-wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {routes.map((variants, i) => variants.map((d, layout) => (
        <g key={d} className={layout ? 'rc-compact' : 'rc-wide'} data-lit={connections[step].includes(i)}>
          <path d={d} />
          {active && connections[step].includes(i) && (
            <g className="rc-packet">
              <animateMotion path={d} dur="3s" repeatCount="indefinite" />
              <g transform={layout ? 'scale(.18 .11)' : 'scale(.085 .14)'}>
                <path d="M-8-11H2L8-5V11H-8Z" fill="#f2efff" />
                <path d="M2-11V-5H8M-5-1H5M-5 4H3" stroke="#6b3bb2" strokeWidth="2" />
              </g>
            </g>
          )}
        </g>
      )))}
    </svg>
  );
}

function Operator() {
  return <g transform="translate(39 73)">
    <ellipse cy="22" rx="16" ry="6" fill="#080914" opacity=".6" />
    <path d="M-12 16V2Q0-10 12 2V16Q0 25-12 16" fill="currentColor" />
    <path d="M0 20V3L12 0V16Z" fill="#100e31" opacity=".38" />
    <circle cy="-9" r="9" fill="#ffc99c" />
    <path d="M-9-7Q-12-19 0-19Q10-19 10-10L4-12L-2-8V-3Z" fill="#373459"/>
  </g>;
}

function Sheet({ title, price }: { title: string; price: string }) {
  return <g className="rc-paper">
    <path fill="#a397dd" d="M-4 4H48V70H-4Z"/>
    <path fill="#f5f3ff" d="M0 0H41L53 12V66H0Z"/>
    <path d="M41 0V12H53" fill="#bab1ef"/>
    <text x="5" y="17" fontSize="11" fontWeight="bold" fill="#362577">{title}</text>
    <path stroke="#acabd1" strokeWidth="3" d="M6 26H45M6 33H39M6 40H26"/>
    <rect x="5" y="47" width="42" height="14" rx="2" fill="#e1dcfa"/>
    <text x="8" y="57" fill="#382674" fontSize="10" fontWeight="bold">{price}</text>
  </g>;
}

function Hub() {
  return <>
    {[105, 94, 83].map(y => <g key={y} transform={`translate(100 ${y})`}>
      <path d="M-60 0V9A60 19 0 0 0 60 9V0" fill="#302464" stroke="#8972ea"/>
      <ellipse rx="60" ry="19" fill="#181534" stroke="currentColor"/>
      <path d="M-44 12Q0 27 44 12" stroke="#ad91ff" strokeWidth="3" fill="none"/>
    </g>)}
    <path d="M48 30V82Q100 116 152 82V30" fill="currentColor" opacity=".14"/>
    <ellipse cx="100" cy="30" rx="52" ry="16" fill="none" stroke="currentColor" strokeDasharray="6 5"/>
    <g className="rc-scanner">
      <rect x="73" y="22" width="54" height="54" rx="13" fill="#faf9ff" stroke="#bca7ff" strokeWidth="3"/>
      <image href="/favicon.svg" x="82" y="31" width="36" height="36"/>
    </g>
    <path className="rc-sweep" d="M39 32H161" stroke="#b8fff2" strokeWidth="2"/>
  </>;
}

function Machine() {
  return <>
    <path fill="#afa7e6" d="M52 70L104 47L154 67L103 93Z"/>
    <path fill="#554f8b" d="M52 70L103 93V110L52 86Z"/>
    <path fill="#353063" d="M103 93L154 67V85L103 110Z"/>
    <ellipse cx="112" cy="76" rx="19" ry="8" fill="#292543" stroke="#dfdbff" strokeWidth="5"/>
    <path d="M72 71V47L95 23" stroke="#25233f" strokeWidth="17" fill="none"/>
    <path d="M72 71V47L95 23" stroke="currentColor" strokeWidth="11" fill="none"/>
    <g className="rc-arm">
      <path d="M95 23L119 41V54" stroke="currentColor" strokeWidth="12" fill="none"/>
      <path d="M119 50V64" stroke="#ebe7ff" strokeWidth="5"/>
      <circle cx="95" cy="23" r="7" fill="#232042" stroke="#fff"/>
      <path d="M109 63L105 59M127 65L133 61" stroke="#ffce81" strokeWidth="2"/>
    </g>
    <circle cx="149" cy="40" r="12" fill="currentColor"/>
    <path d="M143 40H155M149 34V46" stroke="#201743" strokeWidth="3"/>
  </>;
}

export function Station({ step }: { step: number }) {
  return <svg className="rc-model" viewBox="0 0 200 136" aria-hidden="true">
    {step !== 2 && <>
      <path d="M11 84L100 117L189 84V94L100 129L11 94Z" fill="#24203c" stroke="#595582"/>
      <path d="M11 84L100 49L189 84L100 119Z" fill="#272444" stroke="currentColor"/>
      <path d="M32 84L100 57L168 84L100 111Z" fill="currentColor" opacity=".14"/>
      <path d="M114 118L145 106" stroke="currentColor" strokeWidth="3"/>
    </>}
    {step === 2 ? <Hub /> : step === 4 ? <Machine /> : <>
      {step === 1 ? <g transform="translate(27 46)">
        <path d="M0 40V10L15 18V8L30 16V5L47 13V48Z" fill="#9994d9"/>
        <path d="M47 13L65 5V38L47 48Z" fill="#534f92"/>
        <path d="M6 26L38 32" stroke="#241c59" strokeWidth="8" strokeDasharray="6 4"/>
      </g> : <Operator />}
      <g transform="translate(66 17) skewY(13)">
        {step === 6 ? <>
          <rect width="63" height="54" rx="4" fill="#18152e" stroke="currentColor" strokeWidth="2"/>
          <path d="M10 41V32M23 41V23M36 41V29M49 41V12" stroke="currentColor" strokeWidth="7"/>
          <path d="M31 55V68M17 68H45" stroke="#b3abe2" strokeWidth="5"/>
        </> : <Sheet title={['QT','PO','','PO','','INV'][step]} price={step === 0 ? '₹150' : step === 5 ? '₹87k' : '₹135'} />}
      </g>
      {step === 3 ? <g className="rc-alert">
        <path d="M133 36L158 78H108Z" fill="currentColor" strokeLinejoin="round" stroke="currentColor" strokeWidth="6"/>
        <path d="M133 49V62M133 67V71" stroke="#3e1b25" strokeWidth="5"/>
      </g> : step === 6 ? [87,80,73,66].map(y =>
        <ellipse key={y} cx="146" cy={y} rx="15" ry="6" stroke="#ffdb88" fill="#b37b45" strokeWidth="2"/>
      ) : <g transform="translate(138 76)">
        <circle r="15" fill="currentColor"/>
        <path d={step === 1 ? 'M-7 0H7M0-7L7 0L0 7' : 'M-7 0L-2 5L7-5'} fill="none" stroke="#1c193a" strokeWidth="3"/>
      </g>}
    </>}
  </svg>;
}
