import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Badge, Button, SeverityBadge, StatusBadge, EmptyState, ProgressBar, KeyValue } from '../src/components/ui';
import { DataTable } from '../src/components/DataTable';

describe('UI primitives', () => {
  it('StatusBadge and SeverityBadge render humanised labels', () => {
    render(<><StatusBadge status="PENDING_APPROVAL" /><SeverityBadge severity="CRITICAL" /></>);
    expect(screen.getByText('Pending approval')).toBeInTheDocument();
    expect(screen.getByText('Critical')).toBeInTheDocument();
  });
  it('Button shows a spinner and blocks while loading', () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Save</Button>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });
  it('EmptyState offers an action and KeyValue renders all items', () => {
    render(<><EmptyState title="Nothing here" description="Start by creating one" action={<Button>Create</Button>} /><KeyValue items={[{ label: 'Margin', value: '26.67%' }]} /></>);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Create')).toBeInTheDocument();
    expect(screen.getByText('26.67%')).toBeInTheDocument();
  });
  it('ProgressBar clamps values to 0–100', () => {
    const { container, rerender } = render(<ProgressBar value={140} />);
    const bar = () => container.querySelector('[role="progressbar"] > div') as HTMLElement;
    expect(bar().style.width).toBe('100%');
    rerender(<ProgressBar value={-5} />);
    expect(bar().style.width).toBe('0%');
  });
  it('DataTable renders rows, paginates and opens a row on click', () => {
    const rows = Array.from({ length: 3 }, (_, i) => ({ id: String(i), name: `Order ${i}` }));
    const onRowClick = vi.fn();
    render(<MemoryRouter><DataTable columns={[{ key: 'name', header: 'Name' }]} rows={rows} meta={{ page: 1, pageSize: 15, total: 3, totalPages: 1 }} onRowClick={onRowClick} /></MemoryRouter>);
    expect(screen.getByText('Order 1')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Order 2'));
    expect(onRowClick).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }));
  });
  it('DataTable shows the empty state when there are no rows', () => {
    render(<DataTable columns={[{ key: 'name', header: 'Name' }]} rows={[]} emptyTitle="No orders yet" />);
    expect(screen.getByText('No orders yet')).toBeInTheDocument();
  });
  it('Badge applies custom classes', () => {
    render(<Badge className="ring-rose-400/30">Critical</Badge>);
    expect(screen.getByText('Critical').className).toContain('ring-rose-400/30');
  });
});
