import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { CompleteSentenceFields } from '../src/components/quiz/QuestionTypeFields/CompleteSentenceFields';
import { AssociationHintsFields } from '../src/components/quiz/QuestionTypeFields/AssociationHintsFields';
import { MultipleOptionsFields } from '../src/components/quiz/QuestionTypeFields/MultipleOptionsFields';
import { parseRevealPositions } from '../src/utils/letterReveal';
import { type HintDraft } from '../src/components/quiz/QuestionTypeFields/types';

function FormHarness() {
  const [answer, setAnswer] = useState('אב גד');
  const [pre, setPre] = useState<number[]>([]);
  const [hints, setHints] = useState<HintDraft[]>([
    { key: 'a', hintType: 'letter_reveal', hintText: '1', pointsPenalty: 2 },
    { key: 'b', hintType: 'letter_reveal', hintText: '[4]', pointsPenalty: 1 },
  ]);
  return (
    <>
      <CompleteSentenceFields
        questionPoints={10}
        correctAnswerText={answer}
        prerevealedPositions={pre}
        hints={hints}
        errors={{}}
        onCorrectAnswerChange={setAnswer}
        onHintsChange={setHints}
        onPrerevealedPositionsChange={setPre}
      />
      <output>
        {JSON.stringify({
          pre,
          hints: hints.map((hint) => parseRevealPositions(hint.hintText)),
        })}
      </output>
    </>
  );
}

function MultipleOptionsHarness() {
  const [initial, setInitial] = useState(1);
  const [question, setQuestion] = useState('מי הדמות המסתתרת?');
  const [answer, setAnswer] = useState('הדמות');
  const [hints, setHints] = useState<HintDraft[]>([
    { key: 'one', hintType: 'text', hintText: 'רמז ראשון', pointsPenalty: 1 },
    { key: 'two', hintType: 'text', hintText: 'רמז שני', pointsPenalty: 2 },
    { key: 'three', hintType: 'text', hintText: 'רמז שלישי', pointsPenalty: 3 },
  ]);

  return (
    <MultipleOptionsFields
      questionPoints={12}
      initialHintCount={initial}
      onInitialHintCountChange={setInitial}
      questionText={question}
      mediaPath={null}
      mediaUrl={null}
      isSelectingMedia={false}
      correctAnswerText={answer}
      hints={hints}
      errors={{}}
      onQuestionTextChange={setQuestion}
      onSelectMedia={() => undefined}
      onRemoveMedia={() => undefined}
      onCorrectAnswerChange={setAnswer}
      onHintsChange={setHints}
    />
  );
}
it('blocks every letter already used by prereveal or another reveal hint', () => {
  render(<FormHarness />);
  expect(screen.getByText('לאחר רמז זה נשארות 8 מתוך 10 נקודות')).toBeTruthy();
  expect(screen.getByText('לאחר רמז זה נשארות 7 מתוך 10 נקודות')).toBeTruthy();
  const pre = within(
    screen.getByRole('group', { name: 'בחירת אותיות גלויות מראש' }),
  );
  const hint = within(
    screen.getByRole('group', { name: 'בחירת מיקומי אותיות לרמז 1' }),
  );
  expect(
    pre.getByRole('button', { name: 'ב, מיקום 2' }).hasAttribute('disabled'),
  ).toBe(true);
  expect(
    pre.getByRole('button', { name: 'ד, מיקום 5' }).hasAttribute('disabled'),
  ).toBe(true);
  fireEvent.click(pre.getByRole('button', { name: 'א, מיקום 1' }));
  expect(
    hint.getByRole('button', { name: 'א, מיקום 1' }).hasAttribute('disabled'),
  ).toBe(true);
  fireEvent.click(hint.getByRole('button', { name: 'ג, מיקום 4' }));
  expect(screen.getByRole('status').textContent).toBe(
    '{"pre":[0],"hints":[[1,3],[4]]}',
  );
  expect(
    hint.getByRole('button', { name: 'ד, מיקום 5' }).hasAttribute('disabled'),
  ).toBe(true);
  fireEvent.click(hint.getByRole('button', { name: 'ג, מיקום 4' }));
  expect(screen.getByRole('status').textContent).toBe(
    '{"pre":[0],"hints":[[1],[4]]}',
  );
  fireEvent.change(screen.getByLabelText('המילה או הביטוי החסרים'), {
    target: { value: 'א' },
  });
  expect(screen.getByRole('status').textContent).toBe(
    '{"pre":[0],"hints":[[],[]]}',
  );
});
it('association editor has no hints and shows how the points split between correct answers', () => {
  const answers = ['א', 'ב', 'ג', 'ד'].map((answerText, index) => ({
    key: answerText,
    answerText,
    isCorrect: index < 2,
  }));
  const props = {
    answers,
    errors: {},
    onAnswersChange: () => undefined,
  };
  const view = render(
    <AssociationHintsFields questionPoints={20} {...props} />,
  );
  expect(screen.queryByText(/רמז/)).toBeNull();
  expect(screen.getByText('2 נכונות · 2 לא נכונות')).toBeTruthy();
  expect(screen.getByText('כל תשובה נכונה שווה 10 נקודות')).toBeTruthy();
  expect(screen.getAllByText('10 נק׳')).toHaveLength(2);

  view.rerender(
    <AssociationHintsFields
      questionPoints={20}
      {...props}
      answers={answers.map((answer, index) => ({
        ...answer,
        isCorrect: index < 3,
      }))}
    />,
  );
  // An uneven split lists exactly what the live game awards.
  expect(
    screen.getByText('תשובה אחת = 6 · 2 תשובות = 13 · 3 תשובות = 20'),
  ).toBeTruthy();
});

it('shows remaining points beside each graded hint while initial hints stay free', () => {
  render(<MultipleOptionsHarness />);
  expect(screen.getByText(/נשארות 12 נקודות · רמז התחלתי חינם/)).toBeTruthy();
  expect(screen.getByText('נשארות 10 מתוך 12 נקודות')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('הפחתת נקודות לרמז 2'), {
    target: { value: '9' },
  });
  expect(screen.getByText('נשארות 3 מתוך 12 נקודות')).toBeTruthy();
});

it('updates the total remaining points when hints are edited, removed or made free', () => {
  render(<MultipleOptionsHarness />);
  expect(screen.getByText(/לאחר כל הרמזים נשארות 9 נקודות/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('הפחתת נקודות לרמז 3'), {
    target: { value: '9' },
  });
  expect(screen.getByText(/לאחר כל הרמזים נשארות 3 נקודות/)).toBeTruthy();
  fireEvent.click(screen.getByLabelText('הסרת רמז 3'));
  expect(screen.getByText(/לאחר כל הרמזים נשארות 10 נקודות/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('מספר רמזים בתחילת השאלה'), {
    target: { value: '2' },
  });
  expect(screen.getByText(/לאחר כל הרמזים נשארות 12 נקודות/)).toBeTruthy();
});

it('multiple-options editor uses an oral answer and graded text hints', () => {
  render(<MultipleOptionsHarness />);
  expect(
    (screen.getByLabelText('טקסט השאלה') as HTMLTextAreaElement).value,
  ).toBe('מי הדמות המסתתרת?');
  expect(
    (screen.getByLabelText('התשובה הנכונה') as HTMLInputElement).value,
  ).toBe('הדמות');
  expect(screen.queryByRole('button', { name: /הוספת אפשרות/ })).toBeNull();
  expect(screen.getByText('גלוי בהתחלה')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('מספר רמזים בתחילת השאלה'), {
    target: { value: '2' },
  });
  expect(screen.getAllByText('גלוי בהתחלה')).toHaveLength(2);
  expect(screen.getAllByLabelText(/טקסט רמז/)).toHaveLength(3);
  expect(
    (screen.getByLabelText('הפחתת נקודות לרמז 1') as HTMLInputElement)
      .valueAsNumber,
  ).toBe(1);

  fireEvent.change(screen.getByLabelText('טקסט רמז 2'), {
    target: { value: 'רמז שני מעודכן' },
  });
  fireEvent.change(screen.getByLabelText('הפחתת נקודות לרמז 2'), {
    target: { value: '4' },
  });
  expect((screen.getByLabelText('טקסט רמז 2') as HTMLInputElement).value).toBe(
    'רמז שני מעודכן',
  );
  expect(
    (screen.getByLabelText('הפחתת נקודות לרמז 2') as HTMLInputElement)
      .valueAsNumber,
  ).toBe(4);

  fireEvent.click(screen.getByRole('button', { name: 'הוספת רמז' }));
  expect(screen.getAllByLabelText(/טקסט רמז/)).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'הסרת רמז 4' }));
  expect(screen.getAllByLabelText(/טקסט רמז/)).toHaveLength(3);
});
