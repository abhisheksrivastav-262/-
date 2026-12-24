import { ReferendumForm } from '../../referendum-form';

export default function ReferendumPage() {
  return <>
    <section className="simplehero">
      <div className="wrap">
        <nav className="breadcrumbs" aria-label="Breadcrumb"><a href="/">मुखपृष्ठ</a><span>›</span><span>जनमत संग्रह प्रस्ताव</span></nav>
        <span className="eyebrow">नागरिक सहभागिता</span>
        <h1>जनमत संग्रह प्रस्ताव पर अपना मत दें</h1>
        <p>प्रस्ताव पढ़कर सहमति, असहमति, आपत्ति या सुझाव दर्ज करें। आपका अभिमत समिति के Admin panel में समीक्षा के लिए पहुँचेगा।</p>
      </div>
    </section>
    <section className="section referendum-section"><div className="wrap"><ReferendumForm/></div></section>
  </>;
}
