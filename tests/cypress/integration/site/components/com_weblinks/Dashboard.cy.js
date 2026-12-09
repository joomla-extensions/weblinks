describe('Test in frontend that the weblinks dashboard', () => {
  const weblinksListUrl = '/index.php?option=com_weblinks&view=weblinks&filter[search]=&filter[published]=';

  beforeEach(() => {
    cy.doFrontendLogin();
    cy.task('queryDB', "DELETE FROM #__weblinks WHERE title LIKE '%Test weblink%'");
    cy.visit(weblinksListUrl);
  });

  it('can display a list of weblinks', () => {
    cy.db_createWeblink({ title: 'Test weblink 1' })
      .then(() => cy.db_createWeblink({ title: 'Test weblink 2' }))
      .then(() => {
        cy.reload();

        cy.contains('Test weblink 1');
        cy.contains('Test weblink 2');
      });
  });

  it('can open the weblink form', () => {
    cy.task('queryDB', 'DELETE FROM #__weblinks');
    cy.reload();

    cy.contains('No Web Links have been created yet.');
    cy.contains('Add your first Web Link').click();
    cy.contains('Title');
    cy.contains('Alias');
    cy.contains('URL');
  });

  it('can create a weblink', () => {
    cy.visit('/index.php?option=com_weblinks&task=weblink.add');
    cy.get('#jform_title').clear().type('Test weblink');
    cy.get('#jform_url').clear().type('www.example.com');
    cy.contains('Save').click();

    cy.checkForSystemMessage('Web Link successfully submitted.');
  });

  it('cannot create a weblink without title', () => {
    cy.visit('/index.php?option=com_weblinks&task=weblink.add');
    cy.get('#jform_url').clear().type('www.example.com');
    cy.contains('Save').click();
    
    cy.checkForSystemMessage("The form cannot be submitted as it's missing required data.");
  });

  it('can publish the test weblink', () => {
    cy.db_createWeblink({ title: 'Test weblink', state: 0 }).then(() => {
      cy.reload();
      cy.get('#filter_search').clear().type('Test weblink');
      cy.get('.filter-search-bar__button').click();
      cy.contains('Test weblink').should('be.visible');
      cy.checkAllResults();
      cy.clickToolbarButton('Action');
      cy.contains('Publish').click();

      cy.checkForSystemMessage('1 weblinks published');
    });
  });

  it('can unpublish the test weblink', () => {
    cy.db_createWeblink({ title: 'Test weblink', state: 1 }).then(() => {
      cy.reload();
      cy.get('#filter_search').clear().type('Test weblink');
      cy.get('.filter-search-bar__button').click();
      cy.contains('Test weblink').should('be.visible');
      cy.checkAllResults();
      cy.clickToolbarButton('Action');
      cy.contains('Unpublish').click();

      cy.checkForSystemMessage('1 weblinks unpublished');
    });
  });

  it('can trash the test weblink', () => {
    cy.db_createWeblink({ title: 'Test weblink' }).then(() => {
      cy.reload();
      cy.get('#filter_search').clear().type('Test weblink');
      cy.get('.filter-search-bar__button').click();
      cy.contains('Test weblink').should('be.visible');
      cy.checkAllResults();
      cy.clickToolbarButton('Action');
      cy.contains('Trash').click();

      cy.checkForSystemMessage('1 weblinks trashed');
      cy.contains('Clear').click();
    });
  });

  it('can delete the test weblink', () => {
    cy.db_createWeblink({ title: 'Test weblink', state: -2 }).then(() => {
      cy.visit('/index.php?option=com_weblinks&view=weblinks&filter[published]=-2&filter[search]=Test%20weblink');
      cy.contains('#weblinkList', 'Test weblink').should('be.visible');

      cy.checkAllResults();
      cy.contains('Delete').click();
      cy.get('.joomla-dialog-confirm button[data-button-ok]').then(($button) => $button[0].click());

      cy.checkForSystemMessage('1 weblinks deleted');
    });
  });

  it('can batch change the access level', () => {
    cy.db_createWeblink({ title: 'Test weblink 1', alias: 'test-weblink-1' }).then(() => {
      cy.db_createWeblink({ title: 'Test weblink 2', alias: 'test-weblink-2' }).then(() => {
        cy.reload();
        cy.checkAllResults();
        cy.clickToolbarButton('Action');
        cy.contains('Batch').click();
        cy.get('#batch-access').select('Registered');
        cy.contains('Process').click();

        cy.checkForSystemMessage('Batch process completed.');
      });
    });
  });

  it('can batch add tags to weblinks', () => {
    cy.db_createTag({ title: 'Test Tag' }).then(() => {
      cy.db_createWeblink({ title: 'Test weblink 1', alias: 'test-weblink-1' }).then(() => {
        cy.db_createWeblink({ title: 'Test weblink 2', alias: 'test-weblink-2' }).then(() => {
          cy.reload();
          cy.checkAllResults();
          cy.clickToolbarButton('Action');
          cy.contains('Batch').click();
          cy.get('#batch-tag-id').select('Test Tag');
          cy.contains('Process').click();

          cy.checkForSystemMessage('Batch process completed.');
        });
      });
    });
  });
});


describe('Test frontend POST permissions for weblinks as a guest', () => {
  const getCsrfToken = () => {
  return cy.get('input[type="hidden"]').then($inputs => {
    const token = [...$inputs].find(input =>
      input.name.length === 32 && input.value === '1'
    );

    expect(token, 'Joomla CSRF token').to.exist;

    return { [token.name]: '1' };
  });
};

  const postTask = (task, data = {}) => {
    return cy.visit('/index.php?option=com_weblinks&view=weblinks')
      .then(() => getCsrfToken())
      .then(token => {
        return cy.request({
          method: 'POST',
          url: '/index.php?option=com_weblinks',
          form: true,
          followRedirect: false,
          failOnStatusCode: false,
          body: {
            ...token,
            task,
            ...data,
          },
        });
      });
  };

  beforeEach(() => {
    cy.task('queryDB', "DELETE FROM #__weblinks WHERE title LIKE '%Test weblink%'");
  });

  it('cannot create a weblink using a direct POST request', () => {
    postTask('weblink.save', {
      'jform[title]': 'Test weblink unauthorized',
      'jform[alias]': 'test-weblink-unauthorized',
      'jform[url]': 'https://example.com',
      'jform[catid]': 1,
      'jform[state]': 1,
    }).then(() => {
      cy.task(
        'queryDB',
        "SELECT id FROM #__weblinks WHERE title = 'Test weblink unauthorized'"
      ).should('have.length', 0);
    });
  });

  it('cannot publish a weblink using a direct POST request', () => {
    cy.db_createWeblink({
      title: 'Test weblink',
      state: 0,
    }).then(weblink => {
      return postTask('weblinks.publish', {
        'cid[]': [weblink.id],
      }).then(() => {
        cy.task(
          'queryDB',
          `SELECT state FROM #__weblinks WHERE id = ${weblink.id}`
        ).then(rows => {
          expect(Number(rows[0].state)).to.equal(0);
        });
      });
    });
  });

  it('cannot unpublish a weblink using a direct POST request', () => {
    cy.db_createWeblink({
      title: 'Test weblink',
      state: 1,
    }).then(weblink => {
      return postTask('weblinks.unpublish', {
        'cid[]': [weblink.id],
      }).then(() => {
        cy.task(
          'queryDB',
          `SELECT state FROM #__weblinks WHERE id = ${weblink.id}`
        ).then(rows => {
          expect(Number(rows[0].state)).to.equal(1);
        });
      });
    });
  });

  it('cannot trash a weblink using a direct POST request', () => {
    cy.db_createWeblink({
      title: 'Test weblink',
      state: 1,
    }).then(weblink => {
      return postTask('weblinks.trash', {
        'cid[]': [weblink.id],
      }).then(() => {
        cy.task(
          'queryDB',
          `SELECT state FROM #__weblinks WHERE id = ${weblink.id}`
        ).then(rows => {
          expect(Number(rows[0].state)).to.equal(1);
        });
      });
    });
  });

  it('cannot delete a weblink using a direct POST request', () => {
    cy.db_createWeblink({
      title: 'Test weblink',
      state: -2,
    }).then(weblink => {
      return postTask('weblinks.delete', {
        'cid[]': [weblink.id],
      }).then(() => {
        cy.task(
          'queryDB',
          `SELECT id FROM #__weblinks WHERE id = ${weblink.id}`
        ).should('have.length', 1);
      });
    });
  });
});

describe('Test frontend POST permissions for weblinks as a registered user', () => {
  
  const getCsrfToken = () => {
  return cy.get('input[type="hidden"]').then($inputs => {
    const token = [...$inputs].find(input =>
      input.name.length === 32 && input.value === '1'
    );

    expect(token, 'Joomla CSRF token').to.exist;

    return { [token.name]: '1' };
  });
};

  const postTask = (task, data = {}) => {
    return cy.visit('/index.php?option=com_weblinks&view=weblinks')
      .then(() => getCsrfToken())
      .then(token => {
        return cy.request({
          method: 'POST',
          url: '/index.php?option=com_weblinks',
          form: true,
          followRedirect: false,
          failOnStatusCode: false,
          body: {
            ...token,
            task,
            ...data,
          },
        });
      });
  };

  beforeEach(() => {
    cy.db_createUser({ name: 'test user', email: 'test@example.com' });
    cy.doFrontendLogin('test', 'test', null);
    cy.task('queryDB', "DELETE FROM #__weblinks WHERE title LIKE '%Test weblink%'");
  });

  it('cannot create a weblink using a direct POST request', () => {
    postTask('weblink.save', {
      'jform[title]': 'Test weblink unauthorized',
      'jform[alias]': 'test-weblink-unauthorized',
      'jform[url]': 'https://example.com',
      'jform[catid]': 1,
      'jform[state]': 1,
    }).then(() => {
      cy.task(
        'queryDB',
        "SELECT id FROM #__weblinks WHERE title = 'Test weblink unauthorized'"
      ).should('have.length', 0);
    });
  });

  it('cannot publish a weblink using a direct POST request', () => {
    cy.db_createWeblink({
      title: 'Test weblink',
      state: 0,
    }).then(weblink => {
      return postTask('weblinks.publish', {
        'cid[]': [weblink.id],
      }).then(() => {
        cy.task(
          'queryDB',
          `SELECT state FROM #__weblinks WHERE id = ${weblink.id}`
        ).then(rows => {
          expect(Number(rows[0].state)).to.equal(0);
        });
      });
    });
  });

  it('cannot unpublish a weblink using a direct POST request', () => {
    cy.db_createWeblink({
      title: 'Test weblink',
      state: 1,
    }).then(weblink => {
      return postTask('weblinks.unpublish', {
        'cid[]': [weblink.id],
      }).then(() => {
        cy.task(
          'queryDB',
          `SELECT state FROM #__weblinks WHERE id = ${weblink.id}`
        ).then(rows => {
          expect(Number(rows[0].state)).to.equal(1);
        });
      });
    });
  });

  it('cannot trash a weblink using a direct POST request', () => {
    cy.db_createWeblink({
      title: 'Test weblink',
      state: 1,
    }).then(weblink => {
      return postTask('weblinks.trash', {
        'cid[]': [weblink.id],
      }).then(() => {
        cy.task(
          'queryDB',
          `SELECT state FROM #__weblinks WHERE id = ${weblink.id}`
        ).then(rows => {
          expect(Number(rows[0].state)).to.equal(1);
        });
      });
    });
  });

  it('cannot delete a weblink using a direct POST request', () => {
    cy.db_createWeblink({
      title: 'Test weblink',
      state: -2,
    }).then(weblink => {
      return postTask('weblinks.delete', {
        'cid[]': [weblink.id],
      }).then(() => {
        cy.task(
          'queryDB',
          `SELECT id FROM #__weblinks WHERE id = ${weblink.id}`
        ).should('have.length', 1);
      });
    });
  });
});
