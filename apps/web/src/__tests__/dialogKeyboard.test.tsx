import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from '../components/Modal';
import { TeamNameCombobox } from '../components/TeamNameCombobox';
import { I18nProvider } from '../i18n';

const mount = (ui: React.ReactNode) =>
  render(
    <StrictMode>
      <I18nProvider>{ui}</I18nProvider>
    </StrictMode>,
  );

const dialog = (name: string) => screen.getByRole('dialog', { name });
const button = (name: string) => screen.getByRole('button', { name });
const names = () => screen.queryAllByRole('dialog').map((d) => d.querySelector('h2')?.textContent);

/** A button and the dialog it opens, with whatever `children` puts in it. */
function Opener({
  name,
  keepOnBackdrop,
  children,
}: {
  name: string;
  keepOnBackdrop?: boolean;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open {name}</button>
      {open && (
        <Modal title={name} onClose={() => setOpen(false)} keepOnBackdrop={keepOnBackdrop}>
          {children}
          <button onClick={() => setOpen(false)}>Done {name}</button>
        </Modal>
      )}
    </>
  );
}

describe('a dialog', () => {
  it('is announced as modal, by its title', () => {
    mount(<Modal title="Division" onClose={() => {}} children="body" />);
    expect(dialog('Division')).toHaveAttribute('aria-modal', 'true');
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    mount(<Opener name="A" />);
    await user.click(button('Open A'));
    await user.keyboard('{Escape}');
    expect(names()).toEqual([]);
  });

  it('keeps a long draft open on Escape', async () => {
    const user = userEvent.setup();
    mount(<Opener name="A" keepOnBackdrop />);
    await user.click(button('Open A'));
    await user.keyboard('{Escape}');
    expect(names()).toEqual(['A']);
  });
});

describe('Escape with several dialogs open', () => {
  it('closes only the innermost, one press at a time', async () => {
    const user = userEvent.setup();
    mount(
      <Opener name="A">
        <Opener name="B" />
      </Opener>,
    );
    await user.click(button('Open A'));
    await user.click(button('Open B'));
    await user.keyboard('{Escape}');
    expect(names()).toEqual(['A']);
    await user.keyboard('{Escape}');
    expect(names()).toEqual([]);
  });

  it('does not reach the dialog under a draft that stays', async () => {
    const user = userEvent.setup();
    mount(
      <Opener name="A">
        <Opener name="B" keepOnBackdrop />
      </Opener>,
    );
    await user.click(button('Open A'));
    await user.click(button('Open B'));
    await user.keyboard('{Escape}');
    expect(names()).toEqual(['A', 'B']);
  });

  it('closes the one drawn on top of two side by side, whichever opened first', () => {
    function Stacked() {
      const [first, setFirst] = useState(false);
      const [second, setSecond] = useState(true);
      return (
        <>
          <button onClick={() => setFirst(true)}>Open first</button>
          {first && <Modal title="First" onClose={() => setFirst(false)} children="1" />}
          {second && <Modal title="Second" onClose={() => setSecond(false)} children="2" />}
        </>
      );
    }
    mount(<Stacked />);
    fireEvent.click(button('Open first'));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(names()).toEqual(['First']);
  });

  it('ignores the repeats of a key held down', () => {
    const onClose = vi.fn();
    mount(<Modal title="A" onClose={onClose} children="body" />);
    fireEvent.keyDown(document.body, { key: 'Escape', repeat: true });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves alone a dialog on a page hidden under another', () => {
    const under = vi.fn();
    const over = vi.fn();
    mount(
      <>
        <Modal title="Over" onClose={over} children="over" />
        <div hidden>
          <Modal title="Under" onClose={under} children="under" />
        </div>
      </>,
    );
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(under).not.toHaveBeenCalled();
    expect(over).toHaveBeenCalledTimes(1);
  });
});

describe('Escape in the team name box inside a dialog', () => {
  const box = (
    <Opener name="A">
      <TeamNameCombobox
        label="Team"
        value=""
        savedTeams={[{ name: 'RIOT', color: '#ff0000', players: [] }]}
        otherTeamName=""
        onChangeText={() => {}}
        onSelectTeam={() => {}}
        onAddAsNewTeam={() => {}}
      />
    </Opener>
  );

  it('closes the list first, and then the dialog', async () => {
    const user = userEvent.setup();
    mount(box);
    await user.click(button('Open A'));
    await user.click(screen.getByLabelText('Team'));
    expect(button('RIOT')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'RIOT' })).toBeNull();
    expect(names()).toEqual(['A']);
    await user.keyboard('{Escape}');
    expect(names()).toEqual([]);
  });

  it('does so from a team of the list too, going back to the box', async () => {
    const user = userEvent.setup();
    mount(box);
    await user.click(button('Open A'));
    await user.click(screen.getByLabelText('Team'));
    await user.tab();
    expect(button('RIOT')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'RIOT' })).toBeNull();
    expect(screen.getByLabelText('Team')).toHaveFocus();
    expect(names()).toEqual(['A']);
  });
});

describe('the focus', () => {
  it('goes to the panel, not to a field', async () => {
    const user = userEvent.setup();
    mount(<Opener name="A" children={<input aria-label="Field" />} />);
    await user.click(button('Open A'));
    expect(dialog('A')).toHaveFocus();
  });

  it('stays on a field with autoFocus', async () => {
    const user = userEvent.setup();
    mount(<Opener name="A" children={<input aria-label="Field" autoFocus />} />);
    await user.click(button('Open A'));
    expect(screen.getByLabelText('Field')).toHaveFocus();
  });

  it('goes round inside the dialog with Tab, both ways', async () => {
    const user = userEvent.setup();
    mount(
      <>
        <Opener name="A" children={<input aria-label="Field" />} />
        <button>Underneath</button>
      </>,
    );
    await user.click(button('Open A'));
    await user.tab();
    expect(screen.getByLabelText('Field')).toHaveFocus();
    await user.tab();
    expect(button('Done A')).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText('Field')).toHaveFocus();
    await user.tab({ shift: true });
    expect(button('Done A')).toHaveFocus();
  });

  it('comes back into the dialog with Tab after it was lost', async () => {
    const user = userEvent.setup();
    mount(<Opener name="A" />);
    await user.click(button('Open A'));
    act(() => (document.activeElement as HTMLElement).blur());
    await user.tab();
    expect(button('Done A')).toHaveFocus();
  });

  it('returns to what opened each dialog', async () => {
    const user = userEvent.setup();
    mount(
      <Opener name="A">
        <Opener name="B" children={<input aria-label="Field" autoFocus />} />
      </Opener>,
    );
    await user.click(button('Open A'));
    await user.click(button('Open B'));
    await user.keyboard('{Escape}');
    expect(button('Open B')).toHaveFocus();
    await user.click(button('Done A'));
    expect(button('Open A')).toHaveFocus();
  });

  it('returns to what opened a nested dialog closed by its backdrop', async () => {
    const user = userEvent.setup();
    mount(
      <Opener name="A">
        <Opener name="B" />
      </Opener>,
    );
    await user.click(button('Open A'));
    await user.click(button('Open B'));
    await user.click(dialog('B').parentElement!);
    expect(names()).toEqual(['A']);
    expect(button('Open B')).toHaveFocus();
  });

  it('returns to the menu button from a dialog opened by a row of the menu', async () => {
    function Menu() {
      const [open, setOpen] = useState<'menu' | 'settings' | null>(null);
      return (
        <>
          <button onClick={() => setOpen('menu')}>Menu</button>
          {open === 'menu' && (
            <Modal title="Menu" onClose={() => setOpen(null)}>
              <button onClick={() => setOpen('settings')}>Settings</button>
            </Modal>
          )}
          {open === 'settings' && (
            <Modal title="Settings" onClose={() => setOpen(null)} children="body" />
          )}
        </>
      );
    }
    const user = userEvent.setup();
    mount(<Menu />);
    await user.click(button('Menu'));
    await user.click(button('Settings'));
    expect(dialog('Settings')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(button('Menu')).toHaveFocus();
  });

  it('goes to the dialog underneath when what opened this one is gone', async () => {
    function Remove() {
      const [there, setThere] = useState(true);
      const [asking, setAsking] = useState(false);
      return (
        <Modal title="Roster" onClose={() => {}}>
          {there && <button onClick={() => setAsking(true)}>Remove</button>}
          {asking && (
            <Modal title="Sure?" onClose={() => setAsking(false)}>
              <button
                onClick={() => {
                  setThere(false);
                  setAsking(false);
                }}
              >
                Yes
              </button>
            </Modal>
          )}
        </Modal>
      );
    }
    const user = userEvent.setup();
    mount(<Remove />);
    await user.click(button('Remove'));
    await user.click(button('Yes'));
    expect(dialog('Roster')).toHaveFocus();
  });

  it('stays in the dialog when it moves on to its next step', async () => {
    function Steps() {
      const [step, setStep] = useState(1);
      return (
        <Modal title="Goal" onClose={() => {}}>
          {step === 1 ? <button onClick={() => setStep(2)}>Next</button> : 'second'}
        </Modal>
      );
    }
    const user = userEvent.setup();
    mount(<Steps />);
    await user.click(button('Next'));
    expect(dialog('Goal')).toHaveFocus();
  });
});
