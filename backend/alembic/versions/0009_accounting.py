"""Add the private accounting module."""

from alembic import op
import sqlalchemy as sa

revision = "0009_accounting"
down_revision = "0008_geo_delivery"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('finance_attachments',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('filename', sa.String(length=180), nullable=False),
    sa.Column('content_type', sa.String(length=40), nullable=False),
    sa.Column('content', sa.LargeBinary(), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('finance_periods',
    sa.Column('month', sa.Date(), nullable=False),
    sa.Column('closed', sa.Boolean(), nullable=False),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('reason', sa.String(length=500), nullable=True),
    sa.PrimaryKeyConstraint('month')
    )
    op.create_table('finance_settings',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('cutover', sa.Date(), nullable=True),
    sa.Column('paused', sa.Boolean(), nullable=False),
    sa.Column('cash_threshold', sa.Numeric(precision=14, scale=3), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('finance_suppliers',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=180), nullable=False),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('name')
    )
    op.create_table('finance_audit_events',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('admin_id', sa.Integer(), nullable=False),
    sa.Column('action', sa.String(length=48), nullable=False),
    sa.Column('target', sa.String(length=120), nullable=False),
    sa.Column('reason', sa.String(length=500), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['admin_id'], ['admin_users.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('finance_cash_sessions',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('opened_by', sa.Integer(), nullable=False),
    sa.Column('opened_on', sa.Date(), nullable=False),
    sa.Column('opening', sa.Numeric(precision=14, scale=3), nullable=False),
    sa.Column('closed_on', sa.Date(), nullable=True),
    sa.Column('counted', sa.Numeric(precision=14, scale=3), nullable=True),
    sa.Column('expected', sa.Numeric(precision=14, scale=3), nullable=True),
    sa.Column('difference', sa.Numeric(precision=14, scale=3), nullable=True),
    sa.Column('reason', sa.String(length=500), nullable=True),
    sa.ForeignKeyConstraint(['opened_by'], ['admin_users.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('finance_expenses',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('original_id', sa.Integer(), nullable=True),
    sa.Column('supplier_id', sa.Integer(), nullable=False),
    sa.Column('attachment_id', sa.Integer(), nullable=False),
    sa.Column('reference', sa.String(length=120), nullable=False),
    sa.Column('category', sa.String(length=60), nullable=False),
    sa.Column('effective_on', sa.Date(), nullable=False),
    sa.Column('due_on', sa.Date(), nullable=True),
    sa.Column('total', sa.Numeric(precision=14, scale=3), nullable=False),
    sa.CheckConstraint('total > 0', name='finance_expense_positive'),
    sa.ForeignKeyConstraint(['attachment_id'], ['finance_attachments.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['original_id'], ['finance_expenses.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['supplier_id'], ['finance_suppliers.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('supplier_id', 'reference', name='finance_unique_expense')
    )
    op.create_index(op.f('ix_finance_expenses_effective_on'), 'finance_expenses', ['effective_on'], unique=False)
    op.create_index(op.f('ix_finance_expenses_original_id'), 'finance_expenses', ['original_id'], unique=False)
    op.create_table('finance_exports',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('month', sa.Date(), nullable=False),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('content', sa.LargeBinary(), nullable=False),
    sa.ForeignKeyConstraint(['month'], ['finance_periods.month'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('month', 'version', name='finance_export_version')
    )
    op.create_table('finance_requests',
    sa.Column('admin_id', sa.Integer(), nullable=False),
    sa.Column('key', sa.String(length=64), nullable=False),
    sa.Column('fingerprint', sa.String(length=64), nullable=False),
    sa.Column('result', sa.JSON(), nullable=False),
    sa.ForeignKeyConstraint(['admin_id'], ['admin_users.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('admin_id', 'key')
    )
    op.create_table('finance_roles',
    sa.Column('admin_id', sa.Integer(), nullable=False),
    sa.Column('role', sa.String(length=20), nullable=False),
    sa.CheckConstraint("role IN ('manager', 'cashier', 'accountant')", name='finance_valid_role'),
    sa.ForeignKeyConstraint(['admin_id'], ['admin_users.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('admin_id')
    )
    op.create_table('finance_sales',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('order_id', sa.Integer(), nullable=True),
    sa.Column('quote_id', sa.Integer(), nullable=True),
    sa.Column('source', sa.String(length=24), nullable=False),
    sa.Column('reference', sa.String(length=120), nullable=False),
    sa.Column('label', sa.String(length=200), nullable=False),
    sa.Column('total', sa.Numeric(precision=14, scale=3), nullable=False),
    sa.Column('lines', sa.JSON(), nullable=False),
    sa.Column('created_on', sa.Date(), nullable=False),
    sa.Column('realized_on', sa.Date(), nullable=True),
    sa.Column('due_on', sa.Date(), nullable=True),
    sa.Column('cancelled_on', sa.Date(), nullable=True),
    sa.Column('legacy_status', sa.String(length=20), nullable=True),
    sa.Column('reviewed_on', sa.Date(), nullable=True),
    sa.Column('opening_amount', sa.Numeric(precision=14, scale=3), nullable=True),
    sa.CheckConstraint('total > 0', name='finance_sale_positive'),
    sa.ForeignKeyConstraint(['order_id'], ['orders.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['quote_id'], ['quote_requests.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('order_id'),
    sa.UniqueConstraint('source', 'reference', name='finance_sale_source_reference')
    )
    op.create_index(op.f('ix_finance_sales_realized_on'), 'finance_sales', ['realized_on'], unique=False)
    op.create_table('finance_documents',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('sale_id', sa.Integer(), nullable=False),
    sa.Column('original_id', sa.Integer(), nullable=True),
    sa.Column('attachment_id', sa.Integer(), nullable=True),
    sa.Column('kind', sa.String(length=12), nullable=False),
    sa.Column('source', sa.String(length=40), nullable=True),
    sa.Column('number', sa.String(length=120), nullable=True),
    sa.Column('issued_on', sa.Date(), nullable=True),
    sa.Column('customer_label', sa.String(length=200), nullable=False),
    sa.Column('total', sa.Numeric(precision=14, scale=3), nullable=False),
    sa.Column('lines', sa.JSON(), nullable=False),
    sa.Column('tax_breakdown', sa.JSON(), nullable=True),
    sa.Column('voided_on', sa.Date(), nullable=True),
    sa.Column('replacement', sa.Boolean(), nullable=False),
    sa.ForeignKeyConstraint(['attachment_id'], ['finance_attachments.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['original_id'], ['finance_documents.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['sale_id'], ['finance_sales.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('source', 'number', name='finance_document_source_number')
    )
    op.create_index(op.f('ix_finance_documents_issued_on'), 'finance_documents', ['issued_on'], unique=False)
    op.create_index(op.f('ix_finance_documents_original_id'), 'finance_documents', ['original_id'], unique=False)
    op.create_index(op.f('ix_finance_documents_sale_id'), 'finance_documents', ['sale_id'], unique=False)
    op.create_table('finance_movements',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('sale_id', sa.Integer(), nullable=True),
    sa.Column('expense_id', sa.Integer(), nullable=True),
    sa.Column('cash_session_id', sa.Integer(), nullable=True),
    sa.Column('original_id', sa.Integer(), nullable=True),
    sa.Column('kind', sa.String(length=24), nullable=False),
    sa.Column('method', sa.String(length=20), nullable=False),
    sa.Column('effective_on', sa.Date(), nullable=False),
    sa.Column('amount', sa.Numeric(precision=14, scale=3), nullable=False),
    sa.Column('direction', sa.Integer(), nullable=False),
    sa.Column('reference', sa.String(length=120), nullable=True),
    sa.Column('reason', sa.String(length=500), nullable=True),
    sa.CheckConstraint('amount > 0 AND direction IN (-1, 1)', name='finance_valid_movement'),
    sa.CheckConstraint('sale_id IS NULL OR expense_id IS NULL', name='finance_single_movement_target'),
    sa.ForeignKeyConstraint(['cash_session_id'], ['finance_cash_sessions.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['expense_id'], ['finance_expenses.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['original_id'], ['finance_movements.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['sale_id'], ['finance_sales.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('method', 'reference', name='finance_movement_method_reference')
    )
    op.create_index(op.f('ix_finance_movements_cash_session_id'), 'finance_movements', ['cash_session_id'], unique=False)
    op.create_index(op.f('ix_finance_movements_effective_on'), 'finance_movements', ['effective_on'], unique=False)
    op.create_index(op.f('ix_finance_movements_expense_id'), 'finance_movements', ['expense_id'], unique=False)
    op.create_index(op.f('ix_finance_movements_original_id'), 'finance_movements', ['original_id'], unique=False)
    op.create_index(op.f('ix_finance_movements_sale_id'), 'finance_movements', ['sale_id'], unique=False)
    op.create_table('finance_settlements',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('movement_id', sa.Integer(), nullable=False),
    sa.Column('attachment_id', sa.Integer(), nullable=False),
    sa.Column('reference', sa.String(length=120), nullable=False),
    sa.Column('effective_on', sa.Date(), nullable=False),
    sa.Column('gross', sa.Numeric(precision=14, scale=3), nullable=False),
    sa.Column('fees', sa.Numeric(precision=14, scale=3), nullable=False),
    sa.ForeignKeyConstraint(['attachment_id'], ['finance_attachments.id'], ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['movement_id'], ['finance_movements.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('movement_id', 'reference', name='finance_settlement_reference')
    )
    op.create_index(op.f('ix_finance_settlements_effective_on'), 'finance_settlements', ['effective_on'], unique=False)
    op.create_index(op.f('ix_finance_settlements_movement_id'), 'finance_settlements', ['movement_id'], unique=False)
    op.execute("INSERT INTO finance_settings (id, paused, cash_threshold) VALUES (1, false, 1.000)")


def downgrade():
    op.drop_index(op.f('ix_finance_settlements_movement_id'), table_name='finance_settlements')
    op.drop_index(op.f('ix_finance_settlements_effective_on'), table_name='finance_settlements')
    op.drop_table('finance_settlements')
    op.drop_index(op.f('ix_finance_movements_sale_id'), table_name='finance_movements')
    op.drop_index(op.f('ix_finance_movements_original_id'), table_name='finance_movements')
    op.drop_index(op.f('ix_finance_movements_expense_id'), table_name='finance_movements')
    op.drop_index(op.f('ix_finance_movements_effective_on'), table_name='finance_movements')
    op.drop_index(op.f('ix_finance_movements_cash_session_id'), table_name='finance_movements')
    op.drop_table('finance_movements')
    op.drop_index(op.f('ix_finance_documents_sale_id'), table_name='finance_documents')
    op.drop_index(op.f('ix_finance_documents_original_id'), table_name='finance_documents')
    op.drop_index(op.f('ix_finance_documents_issued_on'), table_name='finance_documents')
    op.drop_table('finance_documents')
    op.drop_index(op.f('ix_finance_sales_realized_on'), table_name='finance_sales')
    op.drop_table('finance_sales')
    op.drop_table('finance_roles')
    op.drop_table('finance_requests')
    op.drop_table('finance_exports')
    op.drop_index(op.f('ix_finance_expenses_effective_on'), table_name='finance_expenses')
    op.drop_index(op.f('ix_finance_expenses_original_id'), table_name='finance_expenses')
    op.drop_table('finance_expenses')
    op.drop_table('finance_cash_sessions')
    op.drop_table('finance_audit_events')
    op.drop_table('finance_suppliers')
    op.drop_table('finance_settings')
    op.drop_table('finance_periods')
    op.drop_table('finance_attachments')
