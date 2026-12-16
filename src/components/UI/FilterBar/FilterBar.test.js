import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FilterBar from './FilterBar';

const options = [
  { id: 'symbols', text: 'Symbols', enabled: true },
  { id: 'photos', text: 'Photos', enabled: false }
];

describe('FilterBar', () => {
  it('shows a labelled switch for each option, on or off as given', () => {
    render(<FilterBar onChange={() => {}} options={options} />);

    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByRole('checkbox', { name: 'Symbols' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Photos' })).not.toBeChecked();
  });

  it('passes the toggled option to onChange', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<FilterBar onChange={onChange} options={options} />);

    await user.click(screen.getByRole('checkbox', { name: 'Photos' }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(options[1]);
  });
});
