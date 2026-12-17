import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@konnectere/ui';
import type {
  ConditionLeaf,
  ConditionNode,
  ConditionOp,
  ContextField,
} from '../../api/rules-types';
import { useContentT } from '../../i18n/use-content-t';
import {
  MAX_CONDITION_DEPTH,
  appendChild,
  findField,
  isAll,
  isLeaf,
  isNot,
  issuesAt,
  needsValue,
  newLeaf,
  opsFor,
  parseValue,
  replaceAt,
  valueToText,
  type ConditionIssue,
  type NodePath,
} from '../../lib/rule-conditions';
import { useState } from 'react';

export interface ConditionBuilderProps {
  value: ConditionNode | null;
  onChange: (next: ConditionNode | null) => void;
  schema: readonly ContextField[];
  issues: readonly ConditionIssue[];
}

interface NodeProps {
  node: ConditionNode;
  at: NodePath;
  root: ConditionNode;
  schema: readonly ContextField[];
  issues: readonly ConditionIssue[];
  commit: (next: ConditionNode | null) => void;
}

function IssueList({ issues, at }: { issues: readonly ConditionIssue[]; at: NodePath }) {
  const t = useContentT();
  const own = issuesAt(issues, at);
  if (own.length === 0) return null;
  return (
    <ul className="flex flex-col gap-0.5 text-xs">
      {own.map((issue) => (
        <li
          key={`${issue.code}-${issue.detail ?? ''}`}
          role={issue.severity === 'error' ? 'alert' : undefined}
          className={issue.severity === 'error' ? 'text-destructive' : 'text-warning'}
        >
          {t(`rules.cond.issue.${issue.code}`, { detail: issue.detail ?? '' })}
        </li>
      ))}
    </ul>
  );
}

function ValueInput({
  leaf,
  type,
  label,
  onChange,
}: {
  leaf: ConditionLeaf;
  type: ContextField['type'] | undefined;
  label: string;
  onChange: (value: unknown) => void;
}) {
  const t = useContentT();
  // Texto en edición: se conserva mientras parsea al valor del nodo (permite escribir "1," en listas).
  const [text, setText] = useState(() => valueToText(leaf.value));
  const same = JSON.stringify(parseValue(leaf.op, type, text)) === JSON.stringify(leaf.value);
  const shown = same ? text : valueToText(leaf.value);
  if (!needsValue(leaf.op)) return null;
  if (type === 'boolean') {
    return (
      <Select
        value={typeof leaf.value === 'boolean' ? String(leaf.value) : undefined}
        onValueChange={(next) => onChange(next === 'true')}
      >
        <SelectTrigger aria-label={label} className="w-32">
          <SelectValue placeholder={t('rules.cond.value')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="true">{t('common.yes')}</SelectItem>
          <SelectItem value="false">{t('common.no')}</SelectItem>
        </SelectContent>
      </Select>
    );
  }
  const list = leaf.op === 'in' || leaf.op === 'nin';
  return (
    <Input
      aria-label={label}
      className="w-56"
      value={shown}
      autoComplete="off"
      inputMode={type === 'number' && !list ? 'decimal' : undefined}
      placeholder={list ? t('rules.cond.listPlaceholder') : t('rules.cond.value')}
      onChange={(event) => {
        setText(event.target.value);
        onChange(parseValue(leaf.op, type, event.target.value));
      }}
    />
  );
}

function FieldPicker({
  n,
  path,
  schema,
  onPick,
}: {
  n: string;
  path: string;
  schema: readonly ContextField[];
  onPick: (path: string) => void;
}) {
  const t = useContentT();
  const field = findField(schema, path);
  if (schema.length === 0) {
    return (
      <Input
        aria-label={t('rules.cond.field', { n })}
        className="w-56"
        value={path}
        placeholder="deal.amount"
        autoComplete="off"
        onChange={(event) => onPick(event.target.value)}
      />
    );
  }
  return (
    <Select value={path === '' ? undefined : path} onValueChange={onPick}>
      <SelectTrigger aria-label={t('rules.cond.field', { n })} className="w-56">
        <SelectValue placeholder={t('rules.cond.chooseField')} />
      </SelectTrigger>
      <SelectContent>
        {field || path === '' ? null : <SelectItem value={path}>{path}</SelectItem>}
        {schema.map((f) => (
          <SelectItem key={f.path} value={f.path}>
            {f.label} · {f.path}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function OperatorPicker({
  n,
  op,
  ops,
  onPick,
}: {
  n: string;
  op: ConditionOp;
  ops: readonly ConditionOp[];
  onPick: (op: ConditionOp) => void;
}) {
  const t = useContentT();
  return (
    <Select value={op} onValueChange={(next) => onPick(next as ConditionOp)}>
      <SelectTrigger aria-label={t('rules.cond.operator', { n })} className="w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ops.map((item) => (
          <SelectItem key={item} value={item}>
            {t(`rules.cond.op.${item}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function LeafRow({ node, at, root, schema, issues, commit }: NodeProps & { node: ConditionLeaf }) {
  const t = useContentT();
  // Numeración jerárquica (1, 2.1…) para que cada fila tenga un nombre accesible único.
  const n = at.length === 0 ? '1' : at.map((index) => index + 1).join('.');
  const field = findField(schema, node.path);
  const ops = opsFor(field?.type);
  const set = (next: ConditionLeaf) => commit(replaceAt(root, at, next));
  const withOpValue = (path: string, op: ConditionOp, text: string): ConditionLeaf => {
    const type = findField(schema, path)?.type;
    const value = parseValue(op, type, text);
    return value === undefined ? { path, op } : { path, op, value };
  };
  const rawText = valueToText(node.value);
  const onPath = (path: string) => {
    const type = findField(schema, path)?.type;
    const allowed = opsFor(type);
    const op = allowed.includes(node.op) ? node.op : (allowed[0] ?? 'eq');
    set(withOpValue(path, op, rawText));
  };
  return (
    <div role="group" aria-label={t('rules.cond.rowLabel', { n })} className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <FieldPicker n={n} path={node.path} schema={schema} onPick={onPath} />
        <OperatorPicker
          n={n}
          op={node.op}
          ops={ops}
          onPick={(op) => set(withOpValue(node.path, op, rawText))}
        />
        <ValueInput
          // Al cambiar de operador o campo el editor de texto se reinicia desde el valor del nodo.
          key={`${node.path}|${node.op}`}
          leaf={node}
          type={field?.type}
          label={t('rules.cond.valueFor', { n })}
          onChange={(value) =>
            set(value === undefined ? { path: node.path, op: node.op } : { ...node, value })
          }
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('rules.cond.negate', { n })}
          onClick={() => commit(replaceAt(root, at, { not: node }))}
        >
          {t('rules.cond.not')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('rules.cond.remove', { n })}
          onClick={() => commit(replaceAt(root, at, null))}
        >
          {t('common.delete')}
        </Button>
      </div>
      <IssueList issues={issues} at={at} />
    </div>
  );
}

function GroupBox({
  node,
  at,
  root,
  schema,
  issues,
  commit,
}: NodeProps & { node: { all: ConditionNode[] } | { any: ConditionNode[] } }) {
  const t = useContentT();
  const mode = isAll(node) ? 'all' : 'any';
  const children = isAll(node) ? node.all : node.any;
  const deepEnough = at.length + 1 >= MAX_CONDITION_DEPTH;
  const setMode = (next: string) =>
    commit(replaceAt(root, at, next === 'all' ? { all: children } : { any: children }));
  return (
    <div
      role="group"
      aria-label={t(`rules.cond.group.${mode}`)}
      className="flex flex-col gap-3 rounded-lg border border-border p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Select value={mode} onValueChange={setMode}>
          <SelectTrigger aria-label={t('rules.cond.groupMode')} className="w-72">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('rules.cond.group.all')}</SelectItem>
            <SelectItem value="any">{t('rules.cond.group.any')}</SelectItem>
          </SelectContent>
        </Select>
        {at.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => commit(replaceAt(root, at, null))}
          >
            {t('rules.cond.removeGroup')}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-3 pl-2">
        {children.map((child, index) => (
          <NodeEditor
            key={index}
            node={child}
            at={[...at, index]}
            root={root}
            schema={schema}
            issues={issues}
            commit={commit}
          />
        ))}
      </div>
      <IssueList issues={issues} at={at} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => commit(appendChild(root, at, newLeaf(schema)))}
        >
          {t('rules.cond.addCondition')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={deepEnough}
          onClick={() => commit(appendChild(root, at, { all: [newLeaf(schema)] }))}
        >
          {t('rules.cond.addGroup')}
        </Button>
      </div>
    </div>
  );
}

function NodeEditor(props: NodeProps) {
  const t = useContentT();
  const { node, at, root, commit } = props;
  if (isLeaf(node)) return <LeafRow {...props} node={node} />;
  if (isNot(node)) {
    return (
      <div
        role="group"
        aria-label={t('rules.cond.notGroup')}
        className="flex flex-col gap-2 border-l-2 border-warning pl-3"
      >
        <div className="flex items-center gap-2 text-sm font-medium">
          {t('rules.cond.notGroup')}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => commit(replaceAt(root, at, node.not))}
          >
            {t('rules.cond.unnegate')}
          </Button>
        </div>
        <NodeEditor {...props} node={node.not} at={[...at, 0]} />
      </div>
    );
  }
  return <GroupBox {...props} node={node} />;
}

/** Constructor visual del árbol de condiciones; sin condiciones la regla aplica a todo evento. */
export function ConditionBuilder({ value, onChange, schema, issues }: ConditionBuilderProps) {
  const t = useContentT();
  if (!value) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-muted-foreground">{t('rules.cond.none')}</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => onChange({ all: [newLeaf(schema)] })}
        >
          {t('rules.cond.addCondition')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <NodeEditor
        node={value}
        at={[]}
        root={value}
        schema={schema}
        issues={issues}
        commit={onChange}
      />
      <div>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
          {t('rules.cond.clear')}
        </Button>
      </div>
    </div>
  );
}
