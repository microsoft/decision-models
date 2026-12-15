Fashion-MNIST mini corpus

Source: https://github.com/zalandoresearch/fashion-mnist
Source split: t10k (test)
Source checksums:
  t10k-images-idx3-ubyte.gz  bef4ecab320f06d8554ea6380940ec79
  t10k-labels-idx1-ubyte.gz  bb300cfdad3c16e7a12a480ee83cd310

For each label, the test example with the smallest squared pixel distance from
that class's mean test image was selected without consulting any model output.
Each image was then enlarged from 28x28 to 224x224 with nearest-neighbor scaling
and padded by 16 black pixels on each edge. Filenames retain the original
numeric and text labels.

Selected source test indices:
  0 t-shirt-top: 2286
  1 trouser: 6415
  2 pullover: 1758
  3 dress: 2662
  4 coat: 1856
  5 sandal: 9999
  6 shirt: 3163
  7 sneaker: 412
  8 bag: 1324
  9 ankle-boot: 7713

Copyright © 2017 Zalando SE. Distributed under the MIT License in LICENSE.
