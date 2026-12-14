import React, {PropsWithChildren} from 'react';

type User = {name: string};
type Ids = number[];

type ValueMap = {
  user: User;
  ids: Ids;
};
React.Component;

type Key = keyof ValueMap;

const cache = {
  get<TKey extends Key>(key: TKey): ValueMap[TKey] {
    return localStorage.getItem(key) as unknown as any;
  },
};

const user = cache.get('user');
const ids = cache.get('ids');

type UIKitButtonProps = {
  children: React.ReactNode;
  onClick: () => void;
};
type UIKitLinkProps = {
  children: React.ReactNode;
  href: string;
};

type PolyProps<TComponentType extends React.ElementType, OwnProps> = Omit<OwnProps, keyof TComponentType> &
  Omit<React.ComponentPropsWithoutRef<TComponentType>, 'as'> & {
    as?: TComponentType;
  };

function Button<C extends React.ElementType = 'button'>({as, ...rest}: PropsWithChildren<PolyProps<C, {}>>) {
  const Tag = as ?? 'button';
  return <Tag {...rest} />;
}

export function Host() {
  return <Button as="link" href="" />;
}

type PolymorphicComponentProps<TComponent extends React.ElementType, TOwnProps> = {
  as?: TComponent;
} & Omit<React.ComponentPropsWithoutRef<TComponent>, 'as'> &
  Omit<TOwnProps, keyof TOwnProps>;

function UILink(_props: {variant: 'link-a' | 'link-b'}) {
  return <></>;
}

function UIButton<T extends React.ElementType>({
  as: Tag,
  variant,
  ...rest
}: PolymorphicComponentProps<
  T,
  {variant?: 'button-primary' | 'button-secondary'} & React.DetailedHTMLProps<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    HTMLButtonElement
  >
>) {
  if (Tag) {
    return <Tag {...rest} />;
  }

  // eslint-disable-next-line react/button-has-type
  return <button data-variant={variant} {...rest} />;
}

export function Page() {
  return (
    <>
      <UIButton type="submit">Submit</UIButton>
      <UIButton as="link" href="/">
        Link
      </UIButton>
      <UIButton as={UILink} variant="">
        Link
      </UIButton>
    </>
  );
}
