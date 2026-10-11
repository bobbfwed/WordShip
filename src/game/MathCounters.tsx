import type { MathFact } from '../learning/challenges';

export function MathCounters({ fact }: { fact: MathFact }) {
  const subtract = fact.operation === 'subtraction';
  return <div className="math-counters" data-speech-ignore aria-label={subtract
    ? `${fact.a} objects; ${fact.b} crossed out to take away` : `${fact.a} blue circles plus ${fact.b} green diamonds`}>
    <div className="operand-shapes" aria-hidden="true">
      <span className="shape-group">{Array.from({ length: fact.a }, (_, i) => <i key={i}
        className={`count-shape ${subtract && i >= fact.answer ? 'rectangle removed' : 'circle'}`} />)}{fact.a === 0 && <b>0</b>}</span>
      {!subtract && <><b>+</b><span className="shape-group">{Array.from({ length: fact.b }, (_, i) => <i key={i} className="count-shape diamond" />)}{fact.b === 0 && <b>0</b>}</span></>}
    </div>
    <small>{subtract ? `Take away the ${fact.b} crossed-out ${fact.b === 1 ? 'shape' : 'shapes'}. Count what stays.` : 'Count both groups together.'} · Guided practice</small>
  </div>;
}
